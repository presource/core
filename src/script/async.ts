/**
 * Async task runner.
 *
 * Allows appending multiple async callbacks and then processing them
 * concurrently. Tasks that return `false` — or whose callback rejects — are
 * automatically retried; tasks returning anything else are considered
 * successful. Retries are bounded by {@link MAX_RETRIES}: a task that fails
 * that many passes is marked permanently failed (`pending` cleared,
 * `completed` left `false`) instead of looping forever. An optional
 * `shouldContinue` guard can halt the entire run early — returning `false` or
 * rejecting (a guard rejection kills the run and never escapes as an
 * `unhandledRejection`).
 */

/** Optional input provided to {@link ScriptAsync.process}. */
type Input = {
    /**
     * Called after each successfully-completed task. Returning `false` — or rejecting /
     * throwing synchronously — kills the run: `process` resolves immediately and the
     * tasks that never started stay flagged `pending` (nothing marks them skipped or
     * failed). A guard failure is never retried (the guard is a control signal, not a
     * task pass) and never escapes as an `unhandledRejection`.
     */
    shouldContinue?: () => Promise<boolean>;
};

// The former unused `configs: {}` parameter and its `Configs` type were removed
// (docs/issues/0011 P3, resolved here per the 0011 suggestion "Remove the
// parameter or implement it"): the parameter was never read, and every call site
// in the workspace invokes `scriptAsync()` with no arguments.

/** Retry bound (docs/issues/0001): the number of failed passes a task may take
 * before it is marked permanently failed. A pass fails when the callback
 * returns `false` OR rejects; the count includes the initial pass, so a task
 * that never succeeds runs exactly {@link MAX_RETRIES} times. */
const MAX_RETRIES = 5;

/** A single async task callback. Return `false` (or reject) to signal a retry. */
type Callback = () => Promise<boolean | void>;

/**
 * Signature for {@link scriptAsync}.
 *
 * @returns A handler with `append` and `process` methods.
 */
export type ScriptAsync = () => {
    /** Append a callback to the task queue; returns the handler for chaining. */
    append: (callback: Callback) => ReturnType<ScriptAsync>;
    /** Start (or restart) execution of all pending tasks. */
    process: (input?: Input) => Promise<void>;
};

/** Internal representation of a queued task. */
type Task = {
    callback: Callback;
    flags: {
        /** `true` while the task is still in play. Cleared on success AND when the
         * retry bound is exhausted (a permanently failed task also reads `false`
         * here — `completed` is the flag that tells the two apart). */
        pending: boolean;
        /** `true` once the task has completed successfully. */
        completed: boolean;
    };
    counter: {
        /** Number of failed passes so far (initial pass + retries). */
        retries: number;
    };
};

/**
 * Create an async task runner that executes appended callbacks concurrently.
 *
 * Tasks are started in parallel. If a task returns `false` — or rejects — it is
 * rescheduled (after yielding to the event loop) so other tasks can
 * make progress, up to {@link MAX_RETRIES} passes; past the bound the task is
 * marked permanently failed and drops out of the pending set. The `process`
 * call resolves when every task has settled (succeeded, permanently failed, or
 * the run was killed via `shouldContinue`); rejections never escape as
 * `unhandledRejection` and never wedge the drain (docs/issues/0001).
 *
 * @returns A handler with `append` and `process`.
 */
export const scriptAsync: ScriptAsync = () => {
    const tasks: Task[] = [];

    const handler: ReturnType<ScriptAsync> = {
        append: (callback) => {
            tasks.push({
                callback,
                flags: {
                    pending: true,
                    completed: false
                },
                counter: {
                    retries: 0
                }
            });

            return handler;
        },
        process: async (input) => {
            let killed = false;

            // Deferred resolver – fires when every task has settled or the run is killed
            let notifyDrained: () => void;
            const drained = new Promise<void>((resolve) => {
                notifyDrained = resolve;
            });

            // Track how many tasks are actively running (not yet settled)
            let running = 0;

            /** Fire `notifyDrained` if there is nothing left to do. */
            const checkDrained = () => {
                if (killed) return;
                if (running === 0 && getRemainingTaskPending(tasks) === 0) {
                    notifyDrained();
                }
            };

            /** Execute a single task, handling success / retry / kill logic. */
            const runTask = async (task: Task): Promise<void> => {
                // A killed run settles eagerly at its kill site (`notifyDrained`),
                // so this bare return cannot strand the drain signal. This is also
                // the ONLY killed check on retry re-entry: the retry path below
                // invokes `runTask` unconditionally, so a run killed while a retry
                // timer was pending stops here — before `running++`, before the
                // callback, and without touching the drain bookkeeping.
                if (killed) return;

                // Stale re-entry (the task already settled under another `process()`
                // pass): the drain signal of THIS frame still has to be checked —
                // this re-entry may be the only outstanding work left, and skipping
                // the check is what used to hang the frame forever (docs/issues/0001).
                if (!task.flags.pending) {
                    checkDrained();
                    return;
                }

                running++;
                // A rejection is treated exactly like an explicit `false` retry
                // signal. Without this guard the escaping rejection skipped
                // `running--` and `checkDrained`, hung `process()` on
                // `await drained`, and surfaced only as an `unhandledRejection`
                // (docs/issues/0001).
                let success: boolean | void;
                try {
                    success = await task.callback();
                } catch {
                    success = false;
                }
                running--;

                if (killed) return;

                // `undefined` and `true` are both treated as success
                if (success !== false) {
                    task.flags.pending = false;
                    task.flags.completed = true;
                    task.counter.retries = 0;

                    let keepGoing = true;

                    if (input?.shouldContinue) {
                        // The last unguarded await of `runTask`: an escaping guard
                        // rejection skips `checkDrained` and surfaces through kickoff's
                        // discarded promises — an `unhandledRejection`, plus a wedged
                        // drain when this is the only outstanding task (docs/issues/0001
                        // model). Guard failure is treated as stop — the exact effect of
                        // an explicit `false` — because the guard is a control signal,
                        // not a task pass: no retry, no escape. The call sits INSIDE the
                        // try so a synchronous throw takes the same stop path.
                        try {
                            keepGoing = await input.shouldContinue();
                        } catch {
                            keepGoing = false;
                        }
                    }

                    if (!keepGoing) {
                        killed = true;
                        notifyDrained();
                        return;
                    }
                } else {
                    task.counter.retries++;

                    if (task.counter.retries >= MAX_RETRIES) {
                        // Retry bound reached: mark the task permanently failed and
                        // drop it from the pending set so the run drains instead of
                        // looping forever (docs/issues/0001). `completed` stays false
                        // — the failure is observable as "never re-runs, never
                        // completed".
                        task.flags.pending = false;
                    } else {
                        // Yield to the event loop so other tasks can progress before we retry
                        await new Promise<void>((resolve) => setTimeout(resolve, 0));
                        // Awaited retry: the retried pass runs through this same guarded
                        // bookkeeping, so an error on the retry path lands in this frame
                        // instead of escaping as an unhandled rejection
                        // (docs/issues/0001, former fire-and-forget TODO). The retry is
                        // invoked unconditionally — a kill that landed while this timer
                        // was pending is caught by the top-of-function `killed` entry
                        // guard, which is the single killed check on re-entry (the
                        // retry pass runs no callback and moves no counters in that case,
                        // exactly as the old pre-call `!killed` gate did).
                        await runTask(task);
                    }
                }

                checkDrained();
            };

            // Kick off all currently pending tasks
            const kickoff = () => {
                const pending = tasks.filter((t) => t.flags.pending);

                if (pending.length === 0) {
                    notifyDrained();
                    return;
                }

                pending.forEach((task) => runTask(task));
            };

            kickoff();
            await drained;
        }
    };

    return handler;
};

/** Count how many tasks are still pending. */
const getRemainingTaskPending = (tasks: Task[]) => {
    return tasks.filter((task) => task.flags.pending).length;
};
