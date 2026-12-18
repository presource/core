/**
 * boolean/partial
 *
 * Utilities for partial boolean evaluation. Checks whether ANY (at least one)
 * condition in a case object is truthy or falsy, with recursive support for
 * nested objects.
 */

import { typeSwitch } from '../type';

import { booleanCases } from './cases';

/**
 * Returns true if at least one condition in the cases object is truthy.
 *
 * Recursively evaluates nested objects: an empty nested object is treated as
 * truthy (true), while a non-empty nested object is evaluated by recursing
 * into `booleanPartialTrue`.
 *
 * @param cases - An object whose values are the conditions to evaluate.
 * @returns true if any condition resolves to truthy; false otherwise.
 */
export const booleanPartialTrue = (cases: { [key: string]: any }) => {
  let result = false;
  booleanCases(cases, ({ value }) => {
    const boolValue = typeSwitch(value, {
      // Nested objects recurse through this same helper; an EMPTY nested object is hard-coded truthy
      object: ({ value: objValue }) => (Object.keys(objValue).length ? booleanPartialTrue(objValue) : true),
      default: () => value,
    });
    // The first truthy leaf settles the result; returning it also stops the booleanCases walk
    if (boolValue) return (result = true);
  });
  // Stays false when no leaf, at any depth, evaluated truthy
  return result;
};

/**
 * Returns true if at least one condition in the cases object is falsy.
 *
 * Nested objects are judged by `booleanPartialTrue`, so a nested object only counts as falsy when every one of its leaves is falsy - see the decided-contract note on the object branch below before treating that recursion as a typo.
 *
 * @param cases - An object whose values are the conditions to evaluate.
 * @returns true if any condition resolves to falsy; false otherwise.
 */
export const booleanPartialFalse = (cases: { [key: string]: any }) => {
  let result = false;
  booleanCases(cases, ({ value }) => {
    const boolValue = typeSwitch(value, {
      // DECIDED CONTRACT (resolves the old TODO; docs/issues/0011 caution row) — NOT a
      // swap candidate. Two mechanisms cooperate here:
      //  1. `booleanCases` recurses into nested objects with the SAME callback, so any
      //     falsy nested leaf fires this callback directly and sets the result.
      //  2. This `object:` branch only ever SEES a nested object when that recursion
      //     found no falsy leaf (all leaves truthy at every depth) or an empty object
      //     (hard-coded truthy) — and `booleanPartialTrue(nested)` is `true` in exactly
      //     those cases, so `!boolValue` yields no signal. The shared nested rule is
      //     "a nested object is truthy iff some leaf is truthy"; this helper's falsy
      //     signal is its negation, which is why the recheck can never misfire.
      // Swapping in `booleanPartialFalse` would re-read the nested value as "any leaf
      // falsy" and the caller's `!boolValue` would then report an ALL-TRUTHY nested
      // object as partial-false: `booleanPartialFalse({a:{b:true,c:true}})` flips from
      // the correct `false` to `true` (pinned in partial.test.ts), and the evaluation
      // order pinned by the short-circuit counters changes too. The divergence is
      // deliberate; keep `booleanPartialTrue`.
      object: ({ value: objValue }) => (Object.keys(objValue).length ? booleanPartialTrue(objValue) : true),
      default: () => value,
    });
    // The test is inverted: the FIRST falsy leaf settles the result and stops the booleanCases walk
    if (!boolValue) return (result = true);
  });
  // Stays false when no leaf, at any depth, evaluated falsy
  return result;
};
