import { loopUntil } from '@presource/core';

describe('Until Loop (Basic)', () => {
    // Basic `loopUntil` looping
    test('Should loop until value = 5', () => {
        let value = 0;
        const targetedValue = 5;

        // Running Condition Check
        const condition = () => value === targetedValue;
        // The body just increments; `undefined` is what keeps the loop going, and the
        // condition stops it once the target is reached (a defined return would break instead).
        loopUntil(condition, () => {
            value++;
        });
        // The loop must land exactly on the target value
        expect(value).toBe(targetedValue);
    });

    test('Should break when callback returns a non-undefined value', () => {
        let count = 0;
        const result = loopUntil(() => count === 100, () => {
            count++;
            if (count === 3) return 'break';
        });
        expect(count).toBe(3);
        // The breaking value is stored before the break test and returned (0004 fix)
        expect(result).toBe('break');
    });

    // CONTRACT (docs/issues/0004 fix): `loopUntil` now assigns `params.result` BEFORE the
    // break test AND returns it (src/loop/until.ts — the old no-`return` / void contract
    // and its TODO are gone), matching `loopWhile` and `loopFor`. The returned value comes
    // from the BREAKING iteration; `count` freezes at the breaking pass.
    test('Returns the breaking value, with count frozen at the breaking pass', () => {
        const observed: Record<string, unknown>[] = [];
        let passes = 0;
        let countAtBreak: number | undefined;

        const result = loopUntil(
            () => passes === 100,
            (params) => {
                observed.push({ count: params.count, result: params.result });
                passes++;
                if (passes === 3) {
                    countAtBreak = params.count;
                    return 'halt';
                }
                return undefined;
            },
        );

        expect(passes).toBe(3);
        // A following pass never sees a defined result: every continuing pass stored `undefined`
        expect(observed).toStrictEqual([
            { count: 0, result: undefined },
            { count: 1, result: undefined },
            { count: 2, result: undefined },
        ]);
        // count = the continuing passes before the break; the breaking pass does not advance it
        expect(countAtBreak).toBe(2);
        expect(result).toBe('halt');
    });

    // CONTRACT (verified against src/loop/until.ts:74): the condition is checked
    // in the `while` header BEFORE the first pass, so an already-true condition
    // runs the body ZERO times. The `loopUntil` JSDoc (src/loop/until.ts:50-64)
    // documents that pre-check explicitly — it is `while (!condition)`, not
    // `do … while (!condition)`.
    test('True up-front condition runs the body zero times (do-until JSDoc is wrong)', () => {
        const runs: string[] = [];
        let conditionCalls = 0;

        const result = loopUntil(
            () => {
                conditionCalls++;
                return true;
            },
            () => {
                runs.push('body');
            },
        );

        expect(conditionCalls).toBe(1);
        expect(runs).toStrictEqual([]);
        expect(result).toBeUndefined();
    });

    // CONTRACT: both the condition and the callback receive the SAME mutable
    // params record. Key order matches the object literal at src/loop/until.ts:66-71.
    test('Condition and callback share one params record with the exact key set', () => {
        const conditionSnaps: Record<string, unknown>[] = [];
        const callbackSnaps: Record<string, unknown>[] = [];
        const shared: unknown[] = [];
        let firstParams: unknown = null;
        let passes = 0;

        const condition = (params: any) => {
            conditionSnaps.push({
                keys: Object.keys(params),
                condition: params.condition === condition,
                result: params.result,
                count: params.count,
            });
            shared.push(params);
            return passes === 2;
        };

        const callback = (params: any) => {
            if (firstParams === null) firstParams = params;
            callbackSnaps.push({
                keys: Object.keys(params),
                callback: params.callback === callback,
                sameRecord: params === firstParams,
                result: params.result,
                count: params.count,
            });
            shared.push(params);
            passes++;
            return undefined;
        };

        loopUntil(condition, callback);

        expect(passes).toBe(2);
        // `condition` is evaluated three times: before pass 1, before pass 2, and the stop check
        expect(conditionSnaps).toStrictEqual([
            { keys: ['condition', 'callback', 'result', 'count'], condition: true, result: undefined, count: 0 },
            { keys: ['condition', 'callback', 'result', 'count'], condition: true, result: undefined, count: 1 },
            { keys: ['condition', 'callback', 'result', 'count'], condition: true, result: undefined, count: 2 },
        ]);
        expect(callbackSnaps).toStrictEqual([
            { keys: ['condition', 'callback', 'result', 'count'], callback: true, sameRecord: true, result: undefined, count: 0 },
            { keys: ['condition', 'callback', 'result', 'count'], callback: true, sameRecord: true, result: undefined, count: 1 },
        ]);
        // One single record object for every condition AND callback invocation
        expect(shared.length).toBe(5);
        expect(shared.every((params) => params === firstParams)).toBe(true);
    });

    // CONTRACT: the body break short-circuits the condition, so the condition is
    // called once per pass instead of once-per-pass-plus-the-final-stop-check.
    test('Callback break short-circuits the condition check', () => {
        let conditionCalls = 0;
        let passes = 0;

        loopUntil(
            () => {
                conditionCalls++;
                return passes === 100;
            },
            () => {
                passes++;
                if (passes === 2) return 'stop';
                return undefined;
            },
        );

        expect(passes).toBe(2);
        // Checked before pass 1 and before pass 2 only — the break skips the third check
        expect(conditionCalls).toBe(2);
    });

    // CONTRACT: `count` increments only when the body does NOT break, and
    // `result` only ever stores the `undefined` that allowed the loop to continue.
    test('Counters advance only for passes that do not break', () => {
        const observed: Record<string, unknown>[] = [];
        let passes = 0;

        loopUntil(
            () => passes === 100,
            (params) => {
                observed.push({ count: params.count, result: params.result });
                passes++;
                if (passes === 3) return 'halt';
                return undefined;
            },
        );

        expect(passes).toBe(3);
        expect(observed).toStrictEqual([
            { count: 0, result: undefined },
            { count: 1, result: undefined },
            { count: 2, result: undefined },
        ]);
    });

    // Any defined value — including the falsy ones — is the break signal, and it is
    // returned (docs/issues/0004: store-before-break + the new `return params.result`).
    test.each([0, false, '', null] as const)('Falsy-but-defined return %p stops the loop and is returned', (haltValue) => {
        let passes = 0;
        let conditionCalls = 0;

        const result = loopUntil(
            () => {
                conditionCalls++;
                return passes === 100;
            },
            () => {
                passes++;
                if (passes === 2) return haltValue;
                return undefined;
            },
        );

        expect(passes).toBe(2);
        expect(conditionCalls).toBe(2);
        expect(result).toBe(haltValue);
    });
});
