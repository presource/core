/**
 * Object registry utility.
 *
 * Provides a fluent accessor for storing, retrieving, and iterating
 * key-value pairs in a shared registry object.
 */
import { typeSwitch } from '../type';
import { objectUpdate } from './update';
import { objectCreate } from './create';
import { objectEach } from './each';

/** Acceptable key types for the registry accessor. */
type Key = string | { [key: string]: any };

/** Argument object passed to the `each` iteration callback. */
type Argument = {
    /** The registry key. */
    key: string | number;
    /** The stored value. */
    value: any;
    /** Zero-based index during iteration. */
    index: number;
    /** The registry object. */
    object: { [key: string]: any };
};

/** Callback invoked for each registry entry during `each` iteration. */
type EachCallback = (data: Argument) => any;

/** Handler function invoked when the accessor is called with a function argument. */
type HandlerFunction = (handler: { each: (callback: EachCallback) => any }) => any;

/**
 * Creates a registry accessor for storing, retrieving, and iterating key-value pairs.
 *
 * The returned `accessor` is polymorphic:
 * - Called with a `string` (or `number`) key: gets the value, or sets it when a SECOND argument
 *   is present — even when that argument is `undefined` (argument count, not value, decides).
 * - Called with an `object`: bulk-updates the registry via `objectUpdate`.
 * - Called with an `array`: builds a PLAIN OBJECT keyed by each requested element, where every
 *   value is that key's registry entry (keys missing from the registry are present with an
 *   `undefined` value) — it does not return an array.
 * - Called with a `function`: invokes it with an `{ each }` handler for iteration.
 * - Called with no arguments: returns the raw registry object.
 *
 * @param registry - Optional initial registry store. Defaults to an empty object.
 * @returns A polymorphic accessor function.
 */
export const objectRegistry = (registry: { [key: string]: any } = {}) => {
    // The polymorphic accessor: `typeSwitch` picks a branch from the request's runtime type.
    // Read-vs-write for the string branch is decided by ARGUMENT COUNT, not by the value:
    // `accessor('k')` reads, while `accessor('k', undefined)` stores `undefined` (issue 0010
    // row 3 — the old `value === undefined` sentinel made `undefined` unstorable). The accessor
    // is a FUNCTION EXPRESSION on purpose: `arguments` only exists there (an arrow would
    // resolve it against the enclosing arrow chain, i.e. nowhere).
    const accessor = function (key?: Key | HandlerFunction, value?: any) {
        // Captured before the typeSwitch callbacks run: they are nested arrows, so `arguments`
        // inside them would refer to THEIR (empty) argument lists, not the accessor's.
        const argc = arguments.length;

        // Shared string-branch access: read (no second argument) or write (one present)
        const stringAccess = (keyValue: string) => {
            if (argc < 2) return registry[keyValue];
            registry[keyValue] = value;
            return accessor;
        };

        return typeSwitch(key, {
            // If Function, hand the handler object straight back to the caller ("triggering self")
            function: ({ value }) =>
                value({
                    // `each` forwards the whole registry walk to the caller's callback
                    each: (callback: EachCallback) => objectEach(registry, (data) => callback(data))
                }),
            // If Array, build `{ [requestedKey]: registryValue }` via objectCreate
            array: ({ value }) => objectCreate(value, ({ value: k }) => registry[k]),
            // If Number, reuse the string access with the number coerced into a property key.
            // (Direct call, NOT `data.string(...)`: that helper re-dispatches on its argument,
            // so a numeric value would land back in this `number` case and recurse forever.)
            number: ({ value }) => stringAccess(String(value)),
            // If String, read (no `value` argument) or write (with one)
            string: ({ value: keyValue }) => stringAccess(keyValue),
            // If Object, bulk-update the registry and return the mutated registry object
            object: ({ value }) => objectUpdate(registry, value),
            // Anything else (including no arguments at all) returns the raw registry object
            default: () => registry
        });
    };
    return accessor;
};
