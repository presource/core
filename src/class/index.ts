/**
 * Class utilities barrel.
 *
 * Re-exports `classConstructor` (constructor lookup) and `classCreate` (dynamic class
 * factory). The `ClassConstructor` / `ClassCreate` signature types are `export type`-ed
 * in their source files, so they reach every barrel consumer (root included) through
 * these `export *` lines without changing the runtime surface (docs/issues/0011 P2).
 */
export * from './constructor';
export * from './create';
