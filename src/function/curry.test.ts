import { functionCurry } from '@presource/core';

/**
 * Contract under test: `functionCurry(fn)` (src/function/curry.ts).
 *
 * The implementation fires when `args.length >= fn.length`; anything below that count
 * returns `curried.bind(null, ...args)`. Consequences (the gate used to be exact
 * equality — docs/issues/0011 P3 resolved it to `>=`):
 * - over-applied calls fire immediately, passing EVERY argument through
 * - defaulted parameters shrink `fn.length`, so extra arguments fire with them
 * - rest parameters make `fn.length === 0`, so ANY call count fires
 * - `bind(null, ...)` drops the receiver, so the target always runs with `this === undefined`
 */
describe('Testing Curry Function - the ability to construct curry function easily', () => {
    it('should be able to curry functions', () => {
        // Create a Sum function
        const sum = (a: number, b: number, c: number) => a + b + c;
        const currySum = functionCurry(sum);

        expect(currySum(5, 10, 20)).toBe(35);
        expect(currySum(5)(10)(20)).toBe(35);
        expect(currySum(5, 10)(20)).toBe(35);
        expect(currySum(5)(10, 20)).toBe(35);
    });

    it('should still work with different naming convention', () => {
        // let's create an example
        const divideBy = functionCurry((a: number, b: number) => b / a);
        const multiplyBy = functionCurry((a: number, b: number) => a * b);

        const divideByTwo = divideBy(2);
        expect(divideByTwo(10)).toBe(5);

        const mupltiplyByFive = multiplyBy(5);
        expect(mupltiplyByFive(10)).toBe(50);
    });

    it('returns a function for every partial argument count', () => {
        const spy = vi.fn((a: number, b: number, c: number) => a + b + c);
        const curried = functionCurry(spy);

        expect(typeof curried(1)).toBe('function');
        expect(typeof curried(1)(2)).toBe('function');
        expect(spy).toHaveBeenCalledTimes(0);

        expect(curried(1)(2)(3)).toBe(6);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(1, 2, 3);
    });

    it('fires immediately when the function is over-applied', () => {
        const spy = vi.fn((a: number, b: number, c: number) => a + b + c);
        const curried = functionCurry(spy);

        // 4 >= 3, so the call fires straight away with all four arguments; the target
        // sums a+b+c and simply ignores the fourth (docs/issues/0011 P3 — it used to
        // keep re-binding and never fire)
        expect(curried(1, 2, 3, 4)).toBe(6);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(1, 2, 3, 4);
    });

    it('fires as soon as the argument count reaches fn.length (defaulted parameters)', () => {
        // A defaulted parameter is not counted, so `fn.length` is 1
        const withDefault = (a: number, b = 10) => a + b;
        expect(withDefault.length).toBe(1);

        const curried = functionCurry(withDefault);
        // The declared arity fires immediately, using the default for `b`
        expect(curried(1)).toBe(11);

        // Over-application fires too: both arguments reach the target, replacing the default
        expect(curried(1, 2)).toBe(3);

        // Chaining onto the already-fired result is a TypeError, not a curried call
        expect(() => (functionCurry(withDefault)(1) as any)(2)).toThrow(TypeError);
    });

    it('treats rest parameters as a zero-arity function (any call count fires)', () => {
        const withRest = (...args: number[]) => args.length;
        expect(withRest.length).toBe(0);

        const curried = functionCurry(withRest);
        // `>= 0` holds for every argument count, so each call fires with all of them
        expect(curried()).toBe(0);
        expect(curried(1)).toBe(1);
        expect(curried(1, 2, 3)).toBe(3);
    });

    it('curries zero argument functions', () => {
        const zero = () => 'zero';
        const curried = functionCurry(zero);

        expect(curried()).toBe('zero');
        // Over-application fires as well: `1 >= 0`, and the extra argument is passed through
        expect(curried(1)).toBe('zero');
    });

    it('curries one argument functions', () => {
        const identity = (value: string) => value;
        const curried = functionCurry(identity);

        expect(curried('echo')).toBe('echo');
        // Over-application fires: `2 >= 1`, and the target sees both arguments
        expect(curried('a', 'b')).toBe('a');
    });

    it('keeps the arity of every function form', () => {
        const arrow = (a: number, b: number) => a + b;
        const declared = function (a: number, b: number, c: number) {
            return a + b + c;
        };
        const holder = {
            method(a: number, b: number, c: number, d: number) {
                return a + b + c + d;
            }
        };

        expect([arrow.length, declared.length, holder.method.length]).toStrictEqual([2, 3, 4]);

        expect(functionCurry(arrow)(1)(2)).toBe(3);
        expect(functionCurry(declared)(1)(2)(3)).toBe(6);
        expect(functionCurry(holder.method)(1)(2)(3)(4)).toBe(10);
    });

    it('drops the receiver because the partial is bound to null', () => {
        const holder = {
            value: 7,
            // Methods and plain functions both run with `this === undefined`
            read(this: any) {
                return this === undefined ? 'undefined-this' : String(this.value);
            },
            add(this: any, a: number, b: number) {
                return `${this === undefined ? 'undefined-this' : String(this.value)}:${a}${b}`;
            }
        };

        // A 0-arity method fires straight through `fn(...args)`, losing the receiver
        expect(functionCurry(holder.read)()).toBe('undefined-this');
        // ...and an explicit call site cannot restore it, bound or direct
        expect(functionCurry(holder.add)(1)(2)).toBe('undefined-this:12');
        expect((functionCurry(holder.add)(1) as any).call({ value: 5 }, 2)).toBe('undefined-this:12');

        // Binding the curried wrapper itself is also ignored once it fires
        expect((functionCurry(holder.read) as any).call({ value: 3 })).toBe('undefined-this');
    });

    it('exposes a zero length curried wrapper', () => {
        const curried = functionCurry((a: number, b: number, c: number) => a + b + c);

        // The wrapper is a rest-arity arrow, so `.length` is 0 regardless of the target
        expect(curried.length).toBe(0);
    });
});
