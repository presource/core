/**
 * Object iteration (each) utility.
 *
 * Iterates over the own enumerable properties of an object, invoking a
 * callback for each. Supports both synchronous and async variants.
 * Iteration short-circuits when the callback returns a non-undefined value.
 */

import { isInvalid } from '../is';

/** Arguments passed to the `each` callback. */
type Arguments<T, K extends keyof T> = {
    /** Snapshot of the object's own keys (`Object.keys`, taken once before iteration).
     *  The declared type understates it: at runtime this is a `string[]`. */
    array: keyof T;
    /** Current property key. */
    key: K;
    /** Current property value. */
    value: T[K];
    /** The object being iterated. */
    object: T;
    /** Zero-based iteration index. */
    index: number;
    /** Total number of properties. */
    length: number;
    /** Return value from the most recent callback invocation. */
    result: any;
    /** The callback function itself. */
    callback: Callback<T, K>;
};

/** Callback invoked for each property during iteration. Return non-undefined to break early. */
type Callback<T, K extends keyof T> = (args: Arguments<T, K>) => any;

type Structure = <T extends {}, K extends keyof T>(object: T, callback: Callback<T, K>) => any;

/** Signature of the shared params builder, extended with the calling function's name. */
type ParamsStructure = <T extends {}, K extends keyof T>(object: T, callback: Callback<T, K>, name?: string) => any;

/**
 * Builds the shared mutable parameter object used by both sync and async `each` loops.
 *
 * @param object - The object to iterate.
 * @param callback - The per-property callback.
 * @param name - The calling function's name, used in the nullish guard's error message.
 * @returns The shared, mutable parameter object both `each` loops write into between
 *          callback invocations.
 * @throws {TypeError} `<name>: object is null or undefined` for a nullish `object` — a named
 *          guard replacing the engine's `Object.keys` message, so callers and tests can match
 *          stable text instead of an engine string.
 */
const getParams: ParamsStructure = (object, callback, name = 'objectEach') => {
    // Nullish guard: `Object.keys(null)` used to throw the engine's own message; the named
    // TypeError below says which helper rejected the input.
    if (isInvalid(object)) throw new TypeError(`${name}: object is null or undefined`);

    const array = Object.keys(object);
    const params = {
        array,
        key: undefined,
        value: undefined,
        index: 0,
        object,
        length: array.length,
        result: undefined,
        callback
    };

    return params;
};

/**
 * Synchronously iterates over each property of an object.
 *
 * Returns early (short-circuits) when the callback returns a non-undefined value.
 *
 * @param object - The object to iterate.
 * @param callback - Invoked for each property. Return non-undefined to break.
 * @returns The last callback return value, or `undefined` if none broke the loop.
 * @throws {TypeError} `objectEach: object is null or undefined` for a nullish object.
 */
export const objectEach: Structure = (object, callback) => {
    const params = getParams(object, callback, 'objectEach');
    // One shared params object drives the loop, so the callback sees index/value/length
    for (; params.index < params.length; params.index++) {
        params.key = params.array[params.index];
        params.value = params.object[params.key];
        params.result = callback(params);
        if (params.result !== undefined) break;
    }
    // Whatever the callback last returned: the short-circuit value, or undefined
    return params.result;
};

/**
 * Asynchronously iterates over each property of an object.
 *
 * Awaits the callback for each property. Short-circuits when the callback
 * returns a non-undefined value.
 *
 * @param object - The object to iterate.
 * @param callback - Invoked (awaited) for each property. Return non-undefined to break.
 * @returns The last callback return value, or `undefined` if none broke the loop.
 * @throws {TypeError} `objectEachAsync: object is null or undefined` for a nullish object
 *          (surfaced as a rejected promise).
 */
export const objectEachAsync: Structure = async (object, callback) => {
    const params = getParams(object, callback, 'objectEachAsync');
    for (; params.index < params.length; params.index++) {
        params.key = params.array[params.index];
        params.value = params.object[params.key];
        params.result = await callback(params);
        if (params.result !== undefined) break;
    }
    return params.result;
};
