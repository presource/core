/**
 * Object fill utility.
 *
 * Fills missing properties on a target object with values from a source
 * fill object. Only keys not already present on the target are added.
 */
import { objectEach } from './each';
import { objectHasKey } from './has';

/**
 * Adds properties from `fill` into `object` for every key that does not already exist.
 *
 * Mutates `object` in place, then returns a shallow copy — the DOUBLE-REFERENCE contract
 * (issue 0010 row 4, deliberate): the mutated input and the returned copy are two different
 * objects that share every nested value, so mutating a nested value through either one is
 * visible in the other. This matches the documented "fills missing keys" behaviour while
 * keeping the historical `{ ...object }` return; `objectUpdate` is the mutate-and-return-the-
 * same-reference alternative.
 *
 * @param object - The target object to fill (mutated).
 * @param fill - The source object whose missing keys will be copied over.
 * @returns A shallow copy of the updated `object` (shares nested values with it).
 */
export const objectFill = (object: any, fill: { [key: string]: any }): typeof object => {
  objectEach(fill, ({ key, value }) => {
    if (!objectHasKey(object, key)) {
      object[key] = value;
    }
  });
  return { ...object };
};
