import { test, expectTypeOf } from 'vitest';

import { classConstructor, classCreate } from '@presource/core';
import type { ClassConstructor, ClassCreate } from '@presource/core';

/**
 * Type-level contract for the class helpers' signature types (src/class/constructor.ts,
 * src/class/create.ts).
 *
 * docs/issues/0011 P2: both aliases used to be declared WITHOUT `export`, so the generic
 * contracts were invisible through the barrels. They are `export type`-ed now and reach
 * the root barrel through the `export *` chain; the runtime surface is unchanged (types
 * never appear in `Object.keys`, so the 97-name pin in src/index.test.ts is untouched).
 * NOTE: exporting `ClassConstructor` also forced its shape to match the implementation —
 * instance in, constructor out (the old file-local shape declared the reverse).
 */

test('ClassConstructor / ClassCreate reach the root barrel and type the implementations', () => {
    // The `import type` above fails to compile if either alias is missing from the
    // barrel; the annotations pin each implementation to its exported signature.
    const lookup: ClassConstructor = classConstructor;
    const factory: ClassCreate = classCreate;
    expectTypeOf(lookup).toEqualTypeOf<ClassConstructor>();
    expectTypeOf(factory).toEqualTypeOf<ClassCreate>();
});

test('ClassConstructor maps an instance type to its constructor', () => {
    class Sample {
        value = 1;
    }
    // `classConstructor(new Sample())` types as the constructor producing `Sample`
    expectTypeOf(classConstructor(new Sample())).toEqualTypeOf<new (...args: any[]) => Sample>();
});

test('ClassCreate builds a constructor whose instances carry the shape type', () => {
    const Created = classCreate({ alpha: 1, beta: 'two' });
    expectTypeOf(new Created()).toEqualTypeOf<{ alpha: number; beta: string }>();
});
