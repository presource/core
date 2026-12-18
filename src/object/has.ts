/**
 * Object key-check utility.
 *
 * Determines whether an object has a given property as an own (non-inherited) key.
 */
import { isInvalid } from '../is';

/**
 * Type-guard that checks whether `object` has `key` as an own (non-inherited) property.
 *
 * Enumerability is NOT part of the test: `hasOwnProperty` also answers `true` for a
 * non-enumerable own property, and inherited keys never match.
 *
 * The check is `Object.prototype.hasOwnProperty.call(object, key)`, so a null-prototype
 * object (no `hasOwnProperty` of its own to invoke) answers normally instead of throwing,
 * and a nullish receiver is an explicit `false` instead of an engine `TypeError`.
 *
 * @typeParam T - The type of the object.
 * @param object - The object to check.
 * @param key - The property key to test.
 * @returns `true` if `key` is an own property of `object`; `false` for a nullish receiver.
 */
export const objectHasKey = <T extends {}>(object: T, key: any): key is keyof T =>
    // Nullish receivers answer `false` by rule: there is no own-property table to consult.
    isInvalid(object) ? false : Object.prototype.hasOwnProperty.call(object, key);