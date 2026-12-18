import { test, expectTypeOf } from 'vitest';

import { stringIncludes } from '@presource/core';

/**
 * Type-level contract for `stringIncludes` (src/string/includes.ts).
 *
 * docs/issues/0011 P2: the `Structure` return type used to be `{ [key in keyof T]: any }`
 * (every case key present) while the function only emits the MATCHED keys at runtime.
 * It is now `Partial<{ [key in keyof T]: any }>` — the runtime behaviour is unchanged
 * and stays pinned (e.g. "unmatched keys are absent") in src/string/includes.test.ts.
 *
 * Case values are typed `Callback | string | boolean | any[]` (numbers need an `as any`
 * cast — the runtime suite uses that cast), so the fixtures below use strings.
 */

test('stringIncludes returns a Partial of the case-key map', () => {
    const result = stringIncludes('abc', { a: 'A', b: 'B', c: 'C' });
    expectTypeOf(result).toEqualTypeOf<Partial<{ a: any; b: any; c: any }>>();
});

test('the result is Partial, not the full case-key map (only matched keys exist)', () => {
    const result = stringIncludes('abc', { a: 'A', b: 'B' });
    // A full (non-optional) map would claim every key is present — the Partial says
    // otherwise, which is the whole point of the 0011 fix.
    expectTypeOf(result).not.toEqualTypeOf<{ a: any; b: any }>();
});
