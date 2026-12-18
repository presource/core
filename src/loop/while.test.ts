import { loopWhile } from '@presource/core';

describe('While Loop (Basic)', () => {
    // Basic While Looping
    test('Should loop until value = 5', () => {
        let value = 0;
        const targetedValue = 5;

        // Running Condition Check
        const condition = () => value < targetedValue;
        // The body just increments while the condition holds; `undefined` is what keeps the
        // loop going (a defined return would break it before the condition is consulted).
        loopWhile(condition, () => {
            value++;
        });
        // The loop must land exactly on the target value
        expect(value).toBe(targetedValue);
    });

    test('Should break when callback returns a non-undefined value', () => {
        let count = 0;
        const result = loopWhile(() => count < 100, () => {
            count++;
            if (count === 3) return 'break';
        });
        expect(count).toBe(3);
        // The breaking value is stored before the break test, so it IS returned (0004 fix)
        expect(result).toBe('break');
    });

    // CONTRACT (docs/issues/0004 fix): `params.result` is assigned BEFORE the break test
    // (src/loop/while.ts — for.ts ordering), so even a first-pass break returns its value.
    test('Breaking on the first pass returns the break value', () => {
        let passes = 0;

        const result = loopWhile(
            () => passes < 100,
            () => {
                passes++;
                return 'halted';
            },
        );

        expect(passes).toBe(1);
        expect(result).toBe('halted');
    });

    // CONTRACT: the returned value comes from the BREAKING iteration; `count` freezes at
    // the breaking pass (it only advances on continuing passes). Multi-iteration fixture
    // required by docs/issues/0004 "Tests to add".
    test('Breaking on a later pass returns that pass\'s value with count frozen there', () => {
        const observed: Record<string, unknown>[] = [];
        let passes = 0;
        let countAtBreak: number | undefined;

        const result = loopWhile(
            () => passes < 100,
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

    // CONTRACT: the condition gates the very first pass, so a false condition
    // means zero body runs and an undefined result.
    test('False up-front condition never runs the body and returns undefined', () => {
        const runs: string[] = [];
        let conditionCalls = 0;

        const result = loopWhile(
            () => {
                conditionCalls++;
                return false;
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
    // params record. Key order matches the object literal at src/loop/while.ts:66-71
    // (note it differs from loopUntil's insertion order).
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
                count: params.count,
                result: params.result,
            });
            shared.push(params);
            return passes < 2;
        };

        const callback = (params: any) => {
            if (firstParams === null) firstParams = params;
            callbackSnaps.push({
                keys: Object.keys(params),
                callback: params.callback === callback,
                sameRecord: params === firstParams,
                count: params.count,
                result: params.result,
            });
            shared.push(params);
            passes++;
            return undefined;
        };

        const result = loopWhile(condition, callback);

        expect(passes).toBe(2);
        expect(conditionSnaps).toStrictEqual([
            { keys: ['condition', 'callback', 'count', 'result'], condition: true, count: 0, result: undefined },
            { keys: ['condition', 'callback', 'count', 'result'], condition: true, count: 1, result: undefined },
            { keys: ['condition', 'callback', 'count', 'result'], condition: true, count: 2, result: undefined },
        ]);
        expect(callbackSnaps).toStrictEqual([
            { keys: ['condition', 'callback', 'count', 'result'], callback: true, sameRecord: true, count: 0, result: undefined },
            { keys: ['condition', 'callback', 'count', 'result'], callback: true, sameRecord: true, count: 1, result: undefined },
        ]);
        expect(shared.length).toBe(5);
        expect(shared.every((params) => params === firstParams)).toBe(true);
        expect(result).toBeUndefined();
    });

    // CONTRACT: condition-driven stop runs the check once more than the body;
    // the body-break short-circuits that final check.
    test('Condition check count is passes + 1 on a condition stop and equal on a break', () => {
        let conditionCalls = 0;
        let passes = 0;

        loopWhile(
            () => {
                conditionCalls++;
                return passes < 2;
            },
            () => {
                passes++;
            },
        );

        expect(passes).toBe(2);
        expect(conditionCalls).toBe(3);

        conditionCalls = 0;
        passes = 0;

        loopWhile(
            () => {
                conditionCalls++;
                return passes < 100;
            },
            () => {
                passes++;
                if (passes === 2) return 'stop';
            },
        );

        expect(passes).toBe(2);
        expect(conditionCalls).toBe(2);
    });

    // Any defined value — including the falsy ones — breaks the loop AND is returned
    // (docs/issues/0004: the store now happens before the break test).
    test.each([0, false, '', null] as const)('Falsy-but-defined return %p stops the loop and is returned', (haltValue) => {
        let passes = 0;
        let conditionCalls = 0;

        const result = loopWhile(
            () => {
                conditionCalls++;
                return passes < 100;
            },
            () => {
                passes++;
                if (passes === 2) return haltValue;
            },
        );

        expect(passes).toBe(2);
        expect(conditionCalls).toBe(2);
        expect(result).toBe(haltValue);
    });
});
