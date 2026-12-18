import { scriptAsync, scriptPause } from '@presource/core';

describe('script async requirement', () => {
    it('should execute every function together', async () => {
        const script = scriptAsync();

        const animals: string[] = [];

        // Appending the function
        script.append(async () => {
            animals.push('cat');
            return true;
        });

        script.append(async () => {
            await scriptPause(10);
            animals.push('dog');
            return true;
        });

        script.append(async () => {
            animals.push('mouse');
            return true;
        });

        // Processing the list
        await script.process();

        // Expecting the result: the two immediate tasks run first (in append
        // order), the paused task lands last — proof the tasks are concurrent
        expect(animals).toStrictEqual(['cat', 'mouse', 'dog']);
    });

    it('should execute every function until completion', async () => {
        const script = scriptAsync();
        const fruits: string[] = [];

        script.append(async () => {
            fruits.push('apple');
        });

        script.append(async () => {
            // Basically retry later when 'banana' is in the list
            if (!fruits.includes('banana')) return false;
            // Guard clause passes, now we can add pear to the list
            fruits.push('pear');
        });

        // This comes after, and it adds banana to the list
        script.append(async () => {
            fruits.push('banana');
        });

        // Processing the script
        await script.process();

        // Expect this order
        expect(fruits).toStrictEqual(['apple', 'banana', 'pear']);
    });

    it('should execute all tasks in a complex chain of event', async () => {
        const script = scriptAsync();
        const queue: string[] = [];

        script.append(async () => {
            queue.push('John');
        });

        script.append(async () => {
            if (!queue.includes('Jane')) return false;
            // Jack is waiting for Jane to queue first
            queue.push('Jack');
        });

        script.append(async () => {
            if (!queue.includes('Jack')) return false;
            // Tom is waiting for Jack
            queue.push('Tom');
        });

        script.append(async () => {
            if (!queue.includes('Sarah')) return false;
            // Jane is waiting for Sarah
            queue.push('Jane');
        });

        script.append(async () => {
            queue.push('Tina');
        });

        script.append(async () => {
            queue.push('Sarah');
        });

        await script.process();

        // This is the order
        expect(queue).toStrictEqual(['John', 'Tina', 'Sarah', 'Jane', 'Jack', 'Tom']);
    });

    it('should abort when shouldContinue returns false', async () => {
        const script = scriptAsync();
        const executed: string[] = [];

        for (const name of ['task1', 'task2', 'task3']) {
            script.append(async () => {
                executed.push(name);
                return true;
            });
        }

        let callCount = 0;
        await script.process({
            shouldContinue: async () => {
                callCount++;
                return callCount < 2;
            }
        });

        // The kill lands on the second guard call, but all three tasks had already
        // passed their `killed` check, so each of them still consults the guard:
        // three guard calls for three successful tasks.
        expect(executed).toStrictEqual(['task1', 'task2', 'task3']);
        expect(callCount).toBe(3);
    });

    it('should resolve immediately when no tasks appended', async () => {
        const script = scriptAsync();

        let settled = 'pending';
        const first = script.process().then(() => {
            settled = 'resolved';
        });

        // `kickoff` finds zero pending tasks and resolves the drain signal at once
        // (src/script/async.ts:199-208) — no timer involved, one microtask is enough
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(settled).toBe('resolved');
        expect(await first).toBeUndefined();

        // Re-processing an empty queue keeps resolving with undefined
        expect(await script.process()).toBeUndefined();
    });

    it('should not re-enter a task once the run is killed', async () => {
        // Task A always asks for a retry; task B succeeds and the guard then kills
        // the run. A's scheduled retry fires and re-enters `runTask`, where the
        // top-of-function `if (killed) return;` entry guard stops it before the
        // callback runs again (src/script/async.ts:125) — the retry path invokes
        // `runTask` unconditionally and relies on that single entry check.
        const script = scriptAsync();
        const events: string[] = [];
        let retryCalls = 0;
        let guardCalls = 0;

        script.append(async () => {
            retryCalls++;
            events.push('retry');
            return false;
        });

        script.append(async () => {
            events.push('success');
            return true;
        });

        let settled = 'pending';
        const processed = script
            .process({
                shouldContinue: async () => {
                    guardCalls++;
                    events.push('guard');
                    return false;
                }
            })
            .then(() => {
                settled = 'resolved';
            });

        await processed;
        // One macrotask round: the pending setTimeout(0) retry would have fired by now
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(events).toStrictEqual(['retry', 'success', 'guard']);
        expect(retryCalls).toBe(1);
        expect(guardCalls).toBe(1);
        expect(settled).toBe('resolved');
    });

    it('should resolve before a slow task finishes when the run is killed', async () => {
        // The kill happens while task 1 is still awaiting: its continuation hits the
        // `if (killed) return;` guard right after the callback (src/script/async.ts:150).
        const script = scriptAsync();
        const events: string[] = [];

        script.append(async () => {
            await scriptPause(20);
            events.push('slow');
            return true;
        });

        script.append(async () => {
            events.push('fast');
            return true;
        });

        let settled = 'pending';
        const processed = script
            .process({
                shouldContinue: async () => false
            })
            .then(() => {
                settled = 'resolved';
            });

        // The drain fires from the kill path, while the slow task is still in flight
        await processed;
        expect(events).toStrictEqual(['fast']);
        expect(settled).toBe('resolved');

        // Flush the slow task (real timer, 20ms) and let its killed continuation run
        await scriptPause(30);
        expect(events).toStrictEqual(['fast', 'slow']);
    });

    it('should call shouldContinue once per successful task and kill on the first false', async () => {
        const script = scriptAsync();
        const events: string[] = [];
        let guardCalls = 0;

        script.append(async () => {
            events.push('first-success');
            return true;
        });

        script.append(async () => {
            events.push('second-success');
            return true;
        });

        await script.process({
            shouldContinue: async () => {
                guardCalls++;
                events.push(`guard:${guardCalls}`);
                // Continue after the first success, kill after the second
                return guardCalls === 1;
            }
        });

        expect(events).toStrictEqual(['first-success', 'second-success', 'guard:1', 'guard:2']);
        expect(guardCalls).toBe(2);
    });

    it('should cover checkDrained early return when killed flag is set', async () => {
        // Covers src/script/async.ts:111 — `if (killed) return;` inside `checkDrained`.
        // Both tasks pass their own `killed` check while it is still false, then both
        // await the guard. The guard kills for the FIRST caller (which resolves the
        // drain signal) and lets the SECOND caller through, so that task falls all the
        // way down to `checkDrained()` with `killed` already true: the early return
        // keeps `notifyDrained()` from firing a second time.
        const script = scriptAsync();
        const events: string[] = [];
        let guardCalls = 0;
        let settleCount = 0;

        script.append(async () => {
            events.push('A');
            return true;
        });

        script.append(async () => {
            events.push('B');
            return true;
        });

        const processed = script
            .process({
                shouldContinue: async () => {
                    guardCalls++;
                    // Only the second guard call reports "still allowed to continue"
                    events.push(`guard${guardCalls}:${guardCalls !== 1}`);
                    return guardCalls !== 1;
                }
            })
            .then(() => {
                settleCount++;
            });

        await processed;
        await new Promise<void>((resolve) => setImmediate(resolve));
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(events).toStrictEqual(['A', 'B', 'guard1:false', 'guard2:true']);
        expect(guardCalls).toBe(2);
        // Single settlement: the killed guard suppressed the second drain notification
        expect(settleCount).toBe(1);
    });

    it('should skip a stale retry whose task already completed (runTask pending guard)', async () => {
        // Covers src/script/async.ts:131 — `if (!task.flags.pending) { checkDrained(); return; }`.
        // Two concurrent `process()` calls share one task list: the first call queues a
        // retry (setTimeout(0)) for task A, the second call runs A to completion
        // synchronously, so when the first call's retry re-enters `runTask`, A is no
        // longer pending and must not execute a third time. The extra slow task keeps
        // the first run's drain counter alive so that run still settles.
        const script = scriptAsync();
        const events: string[] = [];
        let aCalls = 0;
        let slowCalls = 0;

        script.append(async () => {
            aCalls++;
            events.push(`a${aCalls}`);
            // First pass asks for a retry, the second pass succeeds
            return aCalls === 1 ? false : true;
        });

        script.append(async () => {
            slowCalls++;
            events.push(`z${slowCalls}`);
            await scriptPause(60);
            events.push('zdone');
            return true;
        });

        let firstState = 'pending';
        let secondState = 'pending';
        const first = script.process().then(() => {
            firstState = 'resolved';
        });
        const second = script.process().then(() => {
            secondState = 'resolved';
        });

        // Both kickoffs run synchronously, and every task body runs synchronously up
        // to its first await — so all four first passes are recorded with no timer or
        // microtask flush involved. The retry timer for A (from the first run) has not
        // been reached yet, and neither run has drained.
        expect(events).toStrictEqual(['a1', 'z1', 'a2', 'z2']);
        expect(aCalls).toBe(2);
        expect(slowCalls).toBe(2);
        expect(firstState).toBe('pending');
        expect(secondState).toBe('pending');

        await Promise.all([first, second]);
        expect(events).toStrictEqual(['a1', 'z1', 'a2', 'z2', 'zdone', 'zdone']);
        // A ran exactly twice: the stale re-entry was short-circuited by the pending guard
        expect(aCalls).toBe(2);
        expect(slowCalls).toBe(2);
        expect(firstState).toBe('resolved');
        expect(secondState).toBe('resolved');
    });

    it('should settle both runs when a stale retry is the first run only task', async () => {
        // Same pending-guard path as above (src/script/async.ts:131-134), but without any
        // other in-flight task: the stale re-entry now checks the drain signal of its own
        // frame before returning, so the first `process()` settles instead of hanging
        // (docs/issues/0001 — this test used to pin the unsettled behaviour on purpose).
        const script = scriptAsync();
        const events: string[] = [];
        let calls = 0;

        script.append(async () => {
            calls++;
            events.push(`run${calls}`);
            return calls === 1 ? false : true;
        });

        let firstState = 'pending';
        const first = script.process().then(() => {
            firstState = 'resolved';
        });
        const second = await script.process();

        // Let the scheduled retry timer (setTimeout(0)) fire and settle
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(events).toStrictEqual(['run1', 'run2']);
        expect(calls).toBe(2);
        expect(second).toBeUndefined();
        expect(firstState).toBe('resolved');
    });

    it('should not run tasks appended after process() has started', async () => {
        // `kickoff` snapshots the pending list synchronously, so a later append is
        // invisible to the in-flight run (src/script/async.ts:199-208).
        const script = scriptAsync();
        let calls = 0;

        const processed = script.process();
        script.append(async () => {
            calls++;
            return true;
        });

        expect(await processed).toBeUndefined();
        expect(calls).toBe(0);

        // The appended task only runs on the next process() call
        await script.process();
        expect(calls).toBe(1);
    });

    it('should return the same handler from append for chaining', async () => {
        const script = scriptAsync();

        const returned = script.append(async () => true);

        expect(returned).toBe(script);
        expect(Object.keys(script)).toStrictEqual(['append', 'process']);
    });

    it('should retry a task that returns false and stop once it succeeds', async () => {
        // `false` is the only retry trigger; the internal retry counter is not
        // exposed, so the observable contract is the exact number of invocations.
        const script = scriptAsync();
        let calls = 0;

        script.append(async () => {
            calls++;
            return calls === 3;
        });

        expect(await script.process()).toBeUndefined();
        // Two retries (calls 1 and 2), success on the third
        expect(calls).toBe(3);
    });

    it('should treat undefined and true returns as success without retrying', async () => {
        const script = scriptAsync();
        let voidCalls = 0;
        let trueCalls = 0;
        let undefinedCalls = 0;

        script.append(async () => {
            voidCalls++;
        });
        script.append(async () => {
            trueCalls++;
            return true;
        });
        script.append(async () => {
            undefinedCalls++;
            return undefined;
        });

        await script.process();

        expect([voidCalls, trueCalls, undefinedCalls]).toStrictEqual([1, 1, 1]);
    });

    it('should only call shouldContinue after a successful task', async () => {
        // A retried (false) task never reaches the guard, so with two successes the
        // guard fires exactly twice even though the retrying task ran twice.
        const script = scriptAsync();
        const events: string[] = [];
        let aCalls = 0;
        let guardCalls = 0;

        script.append(async () => {
            aCalls++;
            events.push(`a${aCalls}`);
            return aCalls === 2;
        });

        script.append(async () => {
            events.push('b');
            return true;
        });

        await script.process({
            shouldContinue: async () => {
                guardCalls++;
                events.push(`g${guardCalls}`);
                return true;
            }
        });

        expect(aCalls).toBe(2);
        expect(guardCalls).toBe(2);
        expect(events).toStrictEqual(['a1', 'b', 'g1', 'a2', 'g2']);
    });

    it('should not re-run completed tasks on a second process call', async () => {
        const script = scriptAsync();
        let calls = 0;

        script.append(async () => {
            calls++;
            return true;
        });

        await script.process();
        const second = await script.process();

        // `kickoff` filters on `flags.pending`, so the completed task is skipped and
        // the empty pending list resolves the drain signal immediately
        expect(calls).toBe(1);
        expect(second).toBeUndefined();
    });

    it('should settle when a task rejects: the rejection is retried up to the bound', async () => {
        // docs/issues/0001 flip: a rejecting task used to escape `await task.callback()`
        // (the unguarded await), skip the `running--`/drain bookkeeping, hang
        // `process()`, and surface only as an `unhandledRejection`. Now a rejection is
        // treated exactly like an explicit `false` retry signal: the task runs up to
        // MAX_RETRIES (5) passes, is then marked permanently failed, and the run
        // settles. Nothing escapes any more — the listener juggling stays only to pin
        // that the escaped-rejection list is exactly empty.
        const script = scriptAsync();
        const events: string[] = [];
        let throwCalls = 0;

        script.append(async () => {
            throwCalls++;
            events.push('throw');
            throw new Error('boom');
        });

        script.append(async () => {
            events.push('ok');
            return true;
        });

        let state = 'pending';
        const processed = script.process().then(() => {
            state = 'resolved';
        });

        const previousListeners = process.listeners('unhandledRejection') as unknown as ((...args: any[]) => void)[];
        const rejections: string[] = [];
        const listener = (reason: unknown) => {
            rejections.push(reason instanceof Error ? reason.message : String(reason));
        };
        process.removeAllListeners('unhandledRejection');
        process.on('unhandledRejection', listener);
        try {
            // The run now SETTLES, so awaiting it is the deterministic barrier;
            // the extra ticks below only give node a chance to publish a
            // rejection nobody handled (there must be none).
            await processed;
            await new Promise<void>((resolve) => setImmediate(resolve));
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        } finally {
            process.removeAllListeners('unhandledRejection');
            previousListeners.forEach((existing) => process.on('unhandledRejection', existing));
        }

        // The rejecting task runs 5 passes (the bound); the healthy task runs its
        // single synchronous pass second (kickoff order), so its event lands second.
        expect(throwCalls).toBe(5);
        expect(events).toStrictEqual(['throw', 'ok', 'throw', 'throw', 'throw', 'throw']);
        expect(state).toBe('resolved');
        expect(rejections).toStrictEqual([]);
    });

    it('should settle when a rejection escapes the retry path itself', async () => {
        // docs/issues/0001 flip: the retry used to be fire-and-forget, so a rejection
        // on a retried pass leaked into the process. The retry is now awaited inside
        // the same guarded frame, and the rejection maps to the bounded retry signal:
        // the task exhausts the bound (5 passes) and the run settles cleanly.
        const script = scriptAsync();
        const events: string[] = [];
        let calls = 0;

        script.append(async () => {
            calls++;
            if (calls === 1) {
                events.push('retry-me');
                return false;
            }
            events.push('throw-on-retry');
            throw new Error('retryboom');
        });

        script.append(async () => {
            events.push('ok');
            return true;
        });

        let state = 'pending';
        const processed = script.process().then(() => {
            state = 'resolved';
        });

        const previousListeners = process.listeners('unhandledRejection') as unknown as ((...args: any[]) => void)[];
        const rejections: string[] = [];
        const listener = (reason: unknown) => {
            rejections.push(reason instanceof Error ? reason.message : String(reason));
        };
        process.removeAllListeners('unhandledRejection');
        process.on('unhandledRejection', listener);
        try {
            // The run now SETTLES, so awaiting it is the deterministic barrier;
            // the extra ticks below only give node a chance to publish a
            // rejection nobody handled (there must be none).
            await processed;
            await new Promise<void>((resolve) => setImmediate(resolve));
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        } finally {
            process.removeAllListeners('unhandledRejection');
            previousListeners.forEach((existing) => process.on('unhandledRejection', existing));
        }

        // Pass 1 asks for a retry; passes 2-5 throw and exhaust the bound
        expect(calls).toBe(5);
        expect(events).toStrictEqual(['retry-me', 'ok', 'throw-on-retry', 'throw-on-retry', 'throw-on-retry', 'throw-on-retry']);
        expect(state).toBe('resolved');
        expect(rejections).toStrictEqual([]);
    });

    it('should retry a rejecting task once and settle when the retry succeeds', async () => {
        // docs/issues/0001 "tests to add": one rejection followed by success — the
        // rejection is the retry signal, the retry counter advances by exactly one
        // pass, and the run settles exactly once.
        const script = scriptAsync();
        const events: string[] = [];
        let calls = 0;
        let settleCount = 0;

        script.append(async () => {
            calls++;
            if (calls === 1) {
                events.push('reject');
                throw new Error('once');
            }
            events.push('succeed');
        });

        await script.process().then(() => {
            settleCount++;
        });

        expect(calls).toBe(2);
        expect(events).toStrictEqual(['reject', 'succeed']);
        expect(settleCount).toBe(1);
    });

    it('should stop at the retry bound and leave the task permanently failed', async () => {
        // docs/issues/0001 "tests to add": a task that always rejects runs exactly
        // MAX_RETRIES passes, the run settles (no infinite loop), and the task is
        // marked permanently failed — `pending` is false, so a second `process()`
        // never re-runs it.
        const script = scriptAsync();
        let calls = 0;
        let settleCount = 0;

        script.append(async () => {
            calls++;
            throw new Error('always');
        });

        await script.process().then(() => {
            settleCount++;
        });

        expect(calls).toBe(5);
        expect(settleCount).toBe(1);

        // Permanently failed: the second run finds nothing pending and does not re-run it
        expect(await script.process()).toBeUndefined();
        expect(calls).toBe(5);
    });

    it('should settle when the shouldContinue guard rejects — rejection is treated as stop', async () => {
        // NEW-1 pin: `await input.shouldContinue()` used to be the last UNGUARDED await
        // of `runTask`. A rejecting guard escaped through kickoff's discarded promises —
        // an `unhandledRejection`, and with a single task a wedged drain (`checkDrained`
        // never ran). A guard rejection is now treated exactly like an explicit `false`:
        // the run is killed and `process()` settles; the rejection never escapes.
        const script = scriptAsync();
        const events: string[] = [];
        let guardCalls = 0;

        script.append(async () => {
            events.push('task');
            return true;
        });

        let state = 'pending';
        const processed = script
            .process({
                shouldContinue: async () => {
                    guardCalls++;
                    events.push('guard');
                    throw new Error('guardboom');
                }
            })
            .then(() => {
                state = 'resolved';
            });

        const previousListeners = process.listeners('unhandledRejection') as unknown as ((...args: any[]) => void)[];
        const rejections: string[] = [];
        const listener = (reason: unknown) => {
            rejections.push(reason instanceof Error ? reason.message : String(reason));
        };
        process.removeAllListeners('unhandledRejection');
        process.on('unhandledRejection', listener);
        try {
            // The run SETTLES, so awaiting it is the deterministic barrier; the extra
            // ticks only give node a chance to publish a rejection nobody handled
            // (there must be none).
            await processed;
            await new Promise<void>((resolve) => setImmediate(resolve));
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        } finally {
            process.removeAllListeners('unhandledRejection');
            previousListeners.forEach((existing) => process.on('unhandledRejection', existing));
        }

        expect(events).toStrictEqual(['task', 'guard']);
        expect(guardCalls).toBe(1);
        expect(state).toBe('resolved');
        expect(rejections).toStrictEqual([]);

        // The killed-by-rejection task was already marked completed when the guard ran
        // (the `false`-kill path marks it before consulting the guard), so a second
        // process() finds nothing pending and consults the guard zero further times.
        expect(await script.process()).toBeUndefined();
        expect(guardCalls).toBe(1);
    });

    it('should settle when the shouldContinue guard throws synchronously', async () => {
        // Same stop path as the rejection case: the guard CALL sits inside the
        // try/catch, so a synchronous throw is caught before any await — nothing
        // escapes as an unhandledRejection and the run still drains.
        const script = scriptAsync();
        const events: string[] = [];
        let guardCalls = 0;

        script.append(async () => {
            events.push('task');
            return true;
        });

        let state = 'pending';
        const processed = script
            .process({
                shouldContinue: () => {
                    guardCalls++;
                    events.push('guard');
                    throw new Error('guardthrow');
                }
            })
            .then(() => {
                state = 'resolved';
            });

        const previousListeners = process.listeners('unhandledRejection') as unknown as ((...args: any[]) => void)[];
        const rejections: string[] = [];
        const listener = (reason: unknown) => {
            rejections.push(reason instanceof Error ? reason.message : String(reason));
        };
        process.removeAllListeners('unhandledRejection');
        process.on('unhandledRejection', listener);
        try {
            await processed;
            await new Promise<void>((resolve) => setImmediate(resolve));
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        } finally {
            process.removeAllListeners('unhandledRejection');
            previousListeners.forEach((existing) => process.on('unhandledRejection', existing));
        }

        expect(events).toStrictEqual(['task', 'guard']);
        expect(guardCalls).toBe(1);
        expect(state).toBe('resolved');
        expect(rejections).toStrictEqual([]);
    });
});
