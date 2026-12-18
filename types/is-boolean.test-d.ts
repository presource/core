import { test, expectTypeOf } from 'vitest';

import { isBooleanTrue, isBooleanFalse } from '@presource/core';

/**
 * Type-level contract for the strict boolean predicates (src/is/boolean.ts).
 *
 * docs/issues/0011 P1: both used to return plain `boolean`, so `if (isBooleanTrue(x))`
 * left `x` as `any`/`unknown`. They are now type predicates (`value is true` /
 * `value is false`), which is a compile-time-only change — the runtime behaviour
 * (`=== true` / `=== false`) is unchanged and stays pinned in src/is/boolean.test.ts.
 */

declare const value: unknown;

test('isBooleanTrue narrows unknown to exactly true', () => {
    if (isBooleanTrue(value)) {
        expectTypeOf(value).toEqualTypeOf<true>();
    }
});

test('isBooleanFalse narrows unknown to exactly false', () => {
    if (isBooleanFalse(value)) {
        expectTypeOf(value).toEqualTypeOf<false>();
    }
});

test('the predicates keep their plain boolean return type outside the narrowing branches', () => {
    expectTypeOf(isBooleanTrue(value)).toEqualTypeOf<boolean>();
    expectTypeOf(isBooleanFalse(value)).toEqualTypeOf<boolean>();
});
