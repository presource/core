/**
 * Function type guards.
 *
 * Provides predicates for detecting regular functions, async functions and
 * generator functions by inspecting the runtime type name.
 */
import { typeName } from '../type';

// Type names used by JavaScript engines to identify function kinds
const nameFunctionSync = 'function';
const nameFunctionAsync = 'asyncfunction';
// Generator kinds (docs/issues/0008 proposal item 4): a generator function's
// constructor is GeneratorFunction / AsyncGeneratorFunction — not Function — so
// typeName reports these distinct names and they must join the allow-list, or
// every isFunction gate (stringSwitch, typeSwitch's handler check, data/list)
// silently skips generators.
const nameFunctionGenerator = 'generatorfunction';
const nameFunctionAsyncGenerator = 'asyncgeneratorfunction';

/**
 * Checks whether a value is a function (sync, async, or either kind of generator).
 *
 * Inspects the value's type name and returns `true` if it matches `'function'`,
 * `'asyncfunction'`, `'generatorfunction'` or `'asyncgeneratorfunction'`, covering
 * traditional, async and generator function declarations.
 *
 * @param unknown - The value to test.
 * @returns `true` if the value is a function, narrowing the type accordingly.
 */
export const isFunction = (unknown: any): unknown is (...args: any[]) => void => {
  // Direct comparisons instead of `[a, b].includes(...)`: no per-call array
  // literal is allocated and no linear scan runs (M14). Behaviour-identical —
  // `Array.prototype.includes` uses the same SameValueZero equality as `===`
  // for these primitive string type names.
  const name = typeName(unknown);
  return (
    name === nameFunctionSync ||
    name === nameFunctionAsync ||
    name === nameFunctionGenerator ||
    name === nameFunctionAsyncGenerator
  );
};

/**
 * Checks whether a value is specifically an async function.
 *
 * Narrows more precisely than {@link isFunction} by matching `'asyncfunction'` and
 * `'asyncgeneratorfunction'` (an async generator is an async function that also
 * yields). Sync generators are rejected — they are not async.
 *
 * @param unknown - The value to test.
 * @returns `true` if the value is an async function, narrowing the type accordingly.
 */
export const isFunctionAsync = (unknown: any): unknown is (...args: any[]) => Promise<any> => {
  const name = typeName(unknown);
  return name === nameFunctionAsync || name === nameFunctionAsyncGenerator;
};
