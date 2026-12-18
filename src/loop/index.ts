/**
 * Loop utilities barrel module.
 *
 * Re-exports all loop abstractions (for, while, until) so they can be
 * imported from a single path.
 *
 * The surface is EXPLICIT (no `export *`) because every loop module now exports
 * its payload types (docs/issues/0011 "unexported public loop Argument types" row)
 * and `Argument` / `Callback` / `Condition` are declared by more than one module —
 * ambiguous star re-exports are TS2308 errors here, and the same collision hazard
 * the 0011 barrel-surface section records for the array/wrapper `isFunction`.
 * `Structure` additionally collides with the array/wrapper `Structure` at the root
 * barrel, so EVERY type here is module-qualified. Values are re-exported by name;
 * types flow under qualified names so a consumer can annotate a saved callback
 * from the root barrel without guessing which module's payload shape a bare name
 * would have picked.
 */

export { loopFor, loopForAsync } from "./for"
export { loopUntil } from "./until"
export { loopWhile } from "./while"

export type { Argument as ForArgument, Callback as ForCallback, Structure as ForStructure, StructureAsync as ForStructureAsync } from "./for"
export type { Argument as UntilArgument, Condition as UntilCondition, Callback as UntilCallback } from "./until"
export type { Argument as WhileArgument, Condition as WhileCondition, Callback as WhileCallback } from "./while"