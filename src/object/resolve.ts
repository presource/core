/**
 * Object resolve utility.
 *
 * Resolves function-valued properties of an object: every such property is invoked
 * against the source object and its return value replaces it in the result; every other
 * value is copied through by reference.
 */
import { isFunction } from '../is';
import { objectEach } from './each';

type Item = { [key: string]: any };

type Structure = (input: Item) => Item;

/**
 * Builds a new object from `data` with every function-valued property resolved.
 *
 * Each own enumerable string key of `data` is visited once: a function value is invoked
 * with the source object as its single argument and its return value is stored; any other
 * value is copied by reference. The result is a fresh object (own enumerable string keys,
 * `Object.keys` order); the input is never mutated. Symbol keys are skipped, matching the
 * `objectEach` walk.
 *
 * @param data - The object whose properties are resolved.
 * @returns A new object with function values replaced by their invocation results.
 * @throws {TypeError} `objectEach: object is null or undefined` for a nullish input.
 */
export const objectResolve: Structure = (data) => {
  const result: Item = {};

  // One visit per own enumerable key: resolve functions, copy everything else through.
  objectEach(data, ({ key, value }: any) => {
    result[key] = isFunction(value) ? value(data) : value;
  });

  return result;
};