import { test, expectTypeOf } from 'vitest';

import type { ObjectConstant } from '@presource/core';
import type { ObjectConstant as ObjectConstantFromObject } from '../src/object';
import type { ObjectConstant as ObjectConstantFromConstant } from '../src/object/constant';

/**
 * Type-level contract for the `ObjectConstant` re-export (src/object/constant.ts, issue 0010
 * P3 row): the type-only export now flows through the object barrel AND the package root, so
 * consumers of `objectAlias` can name it. All three import paths must resolve to the SAME
 * `{ [key: string]: any }` shape.
 */
test('ObjectConstant is reachable from the package root as a type', () => {
    expectTypeOf<ObjectConstant>().toEqualTypeOf<ObjectConstantFromObject>();
    expectTypeOf<ObjectConstant>().toEqualTypeOf<ObjectConstantFromConstant>();
    expectTypeOf<ObjectConstant>().toEqualTypeOf<{ [key: string]: any }>();
});

test('ObjectConstant accepts index-shaped objects and rejects primitives', () => {
    const record: ObjectConstant = { any: 'shape', 1: true };
    expectTypeOf(record).toEqualTypeOf<ObjectConstant>();
    // @ts-expect-error TS2345: a primitive is not assignable to the index-signature type
    const primitive: ObjectConstant = 42;
    void primitive;
});