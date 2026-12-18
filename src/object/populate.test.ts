import { objectPopulate } from '@presource/core';

/**
 * Contract source: `src/object/populate.ts` (implemented 2026-12-18, issue 0010 row 17).
 *
 * `objectPopulate(referencedObject, populationData)` assigns every own enumerable STRING key
 * of `populationData` onto `referencedObject` in place (existing keys overwritten, symbol keys
 * skipped by the `objectEach` walk) and returns the SAME target reference.
 */
describe('objectPopulate', () => {
    test('should be defined', () => {
        expect(objectPopulate).toBeDefined();
    });

    test('populates missing keys in place and returns the same reference', () => {
        const ref: any = { a: 1 };
        const result = objectPopulate(ref, { b: 2 });

        // Identity is preserved — the populated object is the very target
        expect(result).toBe(ref);
        expect(ref).toStrictEqual({ a: 1, b: 2 });
        expect(Object.keys(ref)).toStrictEqual(['a', 'b']);
    });

    test('overwrites existing keys with the population values', () => {
        const ref: any = { a: 'old', keep: 'me' };
        const result = objectPopulate(ref, { a: 'new' });

        expect(result).toBe(ref);
        expect(ref).toStrictEqual({ a: 'new', keep: 'me' });
        // Key order is the target's own order: an existing key keeps its slot
        expect(Object.keys(ref)).toStrictEqual(['a', 'keep']);
    });

    test('copies values by reference, never clones', () => {
        const nested = { deep: true };
        const ref: any = {};
        const result = objectPopulate(ref, { nested });

        expect(result.nested).toBe(nested);
        // Mutating through the target is visible in the source value too
        ref.nested.deep = false;
        expect(nested).toStrictEqual({ deep: false });
    });

    test('writes undefined and null as real values', () => {
        const ref: any = { a: 1 };
        objectPopulate(ref, { b: undefined, c: null });

        expect(ref).toStrictEqual({ a: 1, b: undefined, c: null });
        expect(Object.keys(ref)).toStrictEqual(['a', 'b', 'c']);
    });

    test('skips symbol keys and inherited properties of the population source', () => {
        const symbol = Symbol('s');
        const ref: any = {};
        const source: any = Object.create({ inherited: 'proto' });
        source[symbol] = 'sym';
        source.own = 'yes';

        objectPopulate(ref, source);

        expect(ref).toStrictEqual({ own: 'yes' });
        expect(ref[symbol]).toBeUndefined();
        expect(Object.keys(ref)).toStrictEqual(['own']);
    });

    test('an empty population source leaves the target untouched', () => {
        const ref: any = { a: 1 };
        const result = objectPopulate(ref, {});

        expect(result).toBe(ref);
        expect(ref).toStrictEqual({ a: 1 });
    });

    test('an array population source contributes its index keys', () => {
        const ref: any = { a: 1 };
        const result = objectPopulate(ref, ['x', 'y'] as any);

        expect(result).toBe(ref);
        expect(ref).toStrictEqual({ a: 1, 0: 'x', 1: 'y' });
    });

    test('a nullish population source throws the named objectEach guard', () => {
        const ref: any = { a: 1 };

        expect(() => objectPopulate(ref, null as any)).toThrow('objectEach: object is null or undefined');
        expect(() => objectPopulate(ref, undefined as any)).toThrow('objectEach: object is null or undefined');
        // The target is unchanged when the walk rejects the source
        expect(ref).toStrictEqual({ a: 1 });
    });

    test('reads the population source (the stub never did)', () => {
        // The old stub read nothing; the implementation must observe an enumerable accessor
        let reads = 0;
        const source: any = {};
        Object.defineProperty(source, 'lazy', {
            enumerable: true,
            configurable: true,
            get: () => {
                reads++;
                return 'resolved';
            }
        });

        const ref: any = {};
        objectPopulate(ref, source);

        expect(reads).toBe(1);
        expect(ref).toStrictEqual({ lazy: 'resolved' });
    });
});