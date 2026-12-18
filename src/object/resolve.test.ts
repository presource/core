import { objectResolve } from '@presource/core';

/**
 * Contract source: `src/object/resolve.ts` (implemented 2026-12-18, issue 0010 row 18).
 *
 * `objectResolve(input)` builds a NEW object from the input's own enumerable string keys:
 * a function value is invoked with the source object and its return value is stored; every
 * other value is copied by reference. The input is never mutated.
 */
describe('objectResolve', () => {
    test('should be defined', () => {
        expect(objectResolve).toBeDefined();
    });

    test('resolves function values against the source object', () => {
        const input = { lazy: function () { return 'called'; }, eager: 1 };
        const result = objectResolve(input);

        expect(result).toStrictEqual({ lazy: 'called', eager: 1 });
        expect(Object.keys(result)).toStrictEqual(['lazy', 'eager']);
        // A fresh container, never the input itself
        expect(result).not.toBe(input);
    });

    test('the resolved function receives the source object as its argument', () => {
        const input = { doubled: 'x' } as any;
        let seen: any = null;
        input.pick = function (source: any) {
            seen = source;
            return source.doubled;
        };

        const result = objectResolve(input);

        expect(seen).toBe(input);
        expect(result).toStrictEqual({ doubled: 'x', pick: 'x' });
    });

    test('non-function values are copied through by reference', () => {
        const nested = { deep: 1 };
        const list = [1, 2];
        const input = { nested, list, num: 2, str: 'two', nul: null, und: undefined };

        const result = objectResolve(input);

        expect(result).toStrictEqual({ nested, list, num: 2, str: 'two', nul: null, und: undefined });
        expect(result.nested).toBe(nested);
        expect(result.list).toBe(list);
    });

    test('a function returning undefined resolves to undefined', () => {
        const input = { gone: () => undefined };
        const result = objectResolve(input);

        expect(result).toStrictEqual({ gone: undefined });
        expect('gone' in result).toBe(true);
    });

    test('template markers are plain strings and survive untouched', () => {
        const input = { a: '{{b}}', b: 'raw' };
        const result = objectResolve(input);

        expect(result).toStrictEqual({ a: '{{b}}', b: 'raw' });
        expect(input).toStrictEqual({ a: '{{b}}', b: 'raw' });
    });

    test('skips symbol keys and inherited properties', () => {
        const symbol = Symbol('s');
        const source: any = Object.create({ inherited: () => 'proto' });
        source[symbol] = 'shadowed';
        source.own = 'yes';
        source.fn = () => 'resolved';

        const result = objectResolve(source);

        expect(result).toStrictEqual({ own: 'yes', fn: 'resolved' });
        expect(Object.keys(result)).toStrictEqual(['own', 'fn']);
        expect(result[symbol]).toBeUndefined();
    });

    test('the input is never mutated and every own key is visited once in order', () => {
        const visited: string[] = [];
        const input: any = {};
        Object.defineProperty(input, 'zeta', {
            enumerable: true,
            configurable: true,
            get: () => {
                visited.push('zeta');
                return 1;
            }
        });
        Object.defineProperty(input, 'alpha', {
            enumerable: true,
            configurable: true,
            get: () => {
                visited.push('alpha');
                return 2;
            }
        });

        const result = objectResolve(input);

        expect(visited).toStrictEqual(['zeta', 'alpha']);
        expect(result).toStrictEqual({ zeta: 1, alpha: 2 });
        // The accessors stayed accessors on the input
        expect(Object.getOwnPropertyDescriptor(input, 'zeta')?.get).toBeInstanceOf(Function);
    });

    test('an empty input resolves to a fresh empty object', () => {
        const first = objectResolve({});
        const second = objectResolve({});

        expect(first).toStrictEqual({});
        expect(second).toStrictEqual({});
        expect(first).not.toBe(second);
    });

    test('a nullish input throws the named objectEach guard', () => {
        expect(() => objectResolve(null as any)).toThrow('objectEach: object is null or undefined');
        expect(() => objectResolve(undefined as any)).toThrow('objectEach: object is null or undefined');
    });
});