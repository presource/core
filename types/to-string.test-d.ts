import { test, expectTypeOf } from 'vitest';

import { toString } from '@presource/core';

/**
 * Type-level contract for `toString` (src/to/string.ts).
 *
 * docs/issues/0011 P1: the old signature declared `(...input: any[]) => string` while
 * two-or-more arguments actually returned an ARRAY. The `ToString` overload type now
 * declares both forms truthfully — zero/one argument resolve to `string`, two or more
 * to `string | string[]`. Runtime behaviour is unchanged (the multi-argument array
 * result stays pinned in src/to/string.test.ts).
 */

test('toString resolves to string for the zero- and single-argument forms', () => {
    expectTypeOf(toString()).toEqualTypeOf<string>();
    expectTypeOf(toString(1)).toEqualTypeOf<string>();
    expectTypeOf(toString('x')).toEqualTypeOf<string>();
    expectTypeOf(toString(null)).toEqualTypeOf<string>();
});

test('toString declares the array result for two or more arguments', () => {
    expectTypeOf(toString(1, 2)).toEqualTypeOf<string | string[]>();
    expectTypeOf(toString('a', null, undefined)).toEqualTypeOf<string | string[]>();
});

test('the single-argument form stays usable as a string (the internal call-site shape)', () => {
    // `object/unflatten.ts` does `toString(chain).split('.')` — the overload must keep
    // that chain type-checking for a single argument.
    expectTypeOf(toString(['a', 'b']).split('.')).toEqualTypeOf<string[]>();
});
