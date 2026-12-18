/**
 * Object utility module.
 *
 * Barrel file that re-exports every object-related utility from this package.
 * `./constant` is re-exported for its TYPE surface only: `ObjectConstant` is a type-only
 * export, so it adds nothing to the runtime key list (asserted by the object barrel tests)
 * while making the type nameable by consumers of `objectAlias` (issue 0010 P3 row).
 */
export * from './alias';
export * from './constant';
export * from './create';
export * from './each';
export * from './ensures';
export * from './extract';
export * from './fill';
export * from './filter';
export * from './flatten';
export * from './has';
export * from './map';
export * from './merge';
export * from './observe';
export * from './populate';
export * from './proxy';
export * from './registry';
export * from './resolve';
export * from './scan';
export * from './shuffle';
export * from './switch';
export * from './transform';
export * from './trigger';
export * from './unflatten';
export * from './update';
