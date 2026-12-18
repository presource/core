/**
 * Emptiness-checking utilities.
 *
 * Provides helpers for determining whether a value is "empty" — the contract is
 * "nothing meaningful to read" (docs/issues/0008 proposal item 1). The rule is
 * type-driven (via `typeSwitch`): nullish values are empty outright (fast path),
 * numbers are empty when NaN, strings when blank after trimming, arrays when every
 * element is itself empty, objects when every property value is itself empty — and
 * for everything else (booleans, dates, functions, ...) emptiness is plain
 * falsiness (`!input`), so `false`/`0n` are empty while `true`, `Date`, `Map`,
 * functions, promises, errors and other truthy values are NOT.
 */
import { typeSwitch } from '../type';
import { arrayEach } from '../array';
import { objectEach } from '../object';
// Direct sibling import (not the './' barrel): empty.ts IS part of the is barrel, so a
// barrel import here would close an import cycle.
import { isInvalid } from './invalid';


/**
 * Checks whether a value is empty based on its type.
 *
 * Contract (docs/issues/0008): empty = nothing meaningful to read.
 * - **nullish** (`null` / `undefined`): empty — an `isInvalid` fast path answers before
 *   any type dispatch, so the result never depends on which `typeSwitch` bucket a value
 *   lands in (this also settles `Object.create(null)` routing, cross-link 0006).
 * - **number**: empty when `NaN` (the special-cased branch is kept as-is, so `0` is
 *   NOT empty — the issue file's acceptance list names `isEmpty(0)` true, but its own
 *   `{a:0}` → false row, "recursive rules unchanged" clause and proposal item 1's
 *   "keeping the four special-cased branches" all require the isNaN rule to stand).
 * - **string**: empty when whitespace-trimmed result is `''`
 * - **array**: empty when every element is itself empty (recursive)
 * - **object**: empty when every property value is itself empty (recursive)
 * - **default** (everything else — booleans, bigints, dates, symbols, functions,
 *   promises, errors, class instances, boxed objects): emptiness is `!input`, so a
 *   falsy value (`false`, `0n`, `NaN`-free falsies) is EMPTY and a truthy one is not.
 *
 * @param input - The value to test.
 * @returns `true` if the value is considered empty; `false` otherwise.
 */
export const isEmpty = (input: any) => {
  // Nullish fast path: `null`/`undefined` are "nothing" whatever bucket they would
  // otherwise dispatch to (docs/issues/0008 proposal item 2).
  if (isInvalid(input)) return true;

  return typeSwitch(input, {
    // NaN is treated as an empty number
    number: () => isNaN(input),
    // A string is empty if it contains only whitespace
    string: () => input.trim() === '',
    // An array is empty only if every element is empty (recursive check)
    array: () => isEmptyArray(input),
    // An object is empty only if every property value is empty (recursive check)
    object: () => isEmptyObject(input),
    // Contract decision (docs/issues/0008 proposal item 1): the old `!!input` fallback
    // was inverted relative to the name — truthy junk (Date/Map/Set/function/Promise)
    // reported empty and nullish reported non-empty. Plain falsiness fixes both halves.
    default: () => !input,
  });
};

/**
 * Checks whether an array is empty by recursing into each element.
 *
 * An array is considered empty if every element, when passed to
 * {@link isEmpty}, returns `true`. Short-circuits on the first
 * non-empty element encountered.
 *
 * Null-safety (docs/issues/0008 proposal item 3): nullish input is EMPTY (`true`)
 * instead of throwing, and a wrong-shape value (anything that is not a real array —
 * strings, plain objects, Sets, ...) is NON-empty (`false`) by rule rather than by
 * the accident of `arrayEach`'s length/index access.
 *
 * @param unknown - The array to test.
 * @returns `true` if every element is empty; `false` otherwise.
 */
export const isEmptyArray = <T>(unknown: any): unknown is T[] => {
  // Nullish guard: "nothing to read" = empty, replacing the old TypeError on
  // `arrayEach(null)` (docs/issues/0008).
  if (isInvalid(unknown)) return true;
  // Shape guard: only real arrays are traversed; everything else answers by rule.
  if (!Array.isArray(unknown)) return false;

  // Assume the array is empty until proven otherwise
  let result = true;
  // Iterate over each element; stop early if a non-empty value is found
  arrayEach(unknown, ({ value }) => {
    // If any element is non-empty, mark the array as non-empty
    if (!isEmpty(value)) return (result = false);
  });
  return result;
};

/**
 * Checks whether an object is empty by recursing into each property value.
 *
 * An object is considered empty if every property value, when passed to
 * {@link isEmpty}, returns `true`. Short-circuits on the first
 * non-empty value encountered.
 *
 * Null-safety (docs/issues/0008 proposal item 3): nullish input is EMPTY (`true`)
 * instead of throwing, and a wrong-shape value (anything that is not a non-null
 * object — strings, numbers, functions, ...) is NON-empty (`false`) by rule rather
 * than by the accident of `Object.keys` coercion. Arrays keep enumerating their own
 * index keys (an empty array stays empty); null-prototype objects enumerate their
 * own keys normally.
 *
 * @param unknown - The object to test.
 * @returns `true` if every property value is empty; `false` otherwise.
 */
export const isEmptyObject = (unknown: any): unknown is {} => {
  // Nullish guard: "nothing to read" = empty, replacing the old TypeError on
  // `Object.keys(null)` (docs/issues/0008).
  if (isInvalid(unknown)) return true;
  // Shape guard: only non-null objects are traversed; everything else answers by rule.
  if (typeof unknown !== 'object') return false;

  // Assume the object is empty until proven otherwise
  let result = true;

  // Iterate over each property; stop early if a non-empty value is found
  objectEach(unknown, ({ value }) => {
    // If any property value is non-empty, mark the object as non-empty
    if (!isEmpty(value)) return (result = false);
  });
  return result;
};