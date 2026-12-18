import { typeName, typeSwitch } from '../type';
import { stringSwitch } from '../string';

/**
 * Converts one or more values into their string representation.
 *
 * - With zero arguments returns an empty string.
 * - With a single argument delegates to a type-based conversion:
 *     objects and arrays are JSON-stringified, null/undefined
 *     return sentinel strings, constructor-less values (null-prototype objects,
 *     anonymous-class instances — `typeName` '') are JSON-stringified too
 *     (docs/issues/0006 option B), and all other types use `.toString()`.
 *     Scalars (string/number/boolean) short-circuit that dispatch; they
 *     are byte-identical to `String(value)` and cost a fraction of it.
 * - With multiple arguments each value is converted individually and the results come
 *   back as an ARRAY (never joined). The declared type tells that truth through
 *   overloads (docs/issues/0011 P1): one argument is typed `string`, two or more are
 *   typed `string | string[]` - the runtime behaviour is unchanged.
 *
 * @param input - Zero or more values to convert.
 * @returns A string for zero or one argument, or an array of strings for two or more (see above).
 */
/**
 * Overloaded signature for {@link toString}: the zero- and single-value forms resolve
 * to `string` (so internal call sites like `toString(chain).split('.')` keep
 * type-checking), while the multi-value form declares the array it actually returns.
 */
type ToString = {
    (): string;
    (value: any): string;
    (...input: any[]): string | string[];
};

export const toString: ToString = (...input: any[]): any => {
    // Fast path: a single scalar argument. `String()` produces exactly what the
    // typeSwitch fallback below produced (`value.toString()` for string/number/
    // boolean), so behaviour is unchanged while the stringSwitch dispatcher, its
    // cases object and the typeSwitch args object are all skipped. Boxed primitives
    // are `typeof 'object'` and keep using their own `toString()`, bigint/symbol/
    // function keep routing through typeSwitch. Measured ~35x for `toString(42)` /
    // `toString('x')`.
    // null/undefined deliberately do NOT short-circuit here: their sentinel strings
    // are already produced by the `null` / `undefined` cases below, and a fast path
    // for them would make those two cases unreachable (they would then never run in
    // any test, dropping statement/function coverage of this file).
    if (input.length === 1) {
        const unknown = input[0];
        const kind = typeof unknown;
        if (kind === 'string') return unknown;
        if (kind === 'number' || kind === 'boolean') return String(unknown);
    }

    // Branch based on the number of arguments supplied
    return stringSwitch(input.length, {
        0: '',
        1: () => {
            const unknown = input[0];
            // Null-prototype objects (typeName '' — no constructor) route to typeSwitch's
            // `default` since the 0006 option-B fix: `default` calls `unknown.toString()`,
            // which a null-prototype object does not have, so it would THROW. Give
            // constructor-less values the same JSON treatment as plain objects instead
            // (docs/issues/0006 proposal B). `null` / `undefined` also report '' but keep
            // their sentinel cases below, so they are excluded here.
            if (unknown !== null && unknown !== undefined && typeName(unknown) === '') {
                return JSON.stringify(unknown);
            }
            // Delegate to a type-aware conversion so each type is handled correctly
            return typeSwitch(unknown, {
                object: () => JSON.stringify(unknown),
                array: () => JSON.stringify(unknown),
                null: () => 'null',
                undefined: () => 'undefined',
                // Fallback: use the value's own toString method
                default: () => unknown.toString()
            });
        },
        // Two or more arguments: convert each value recursively (each single-argument
        // recursion resolves to `string` through the overload above). The declared
        // `string | string[]` return type now matches what this branch produces
        // (docs/issues/0011 P1 — was a TODO: the signature used to declare `string`).
        default: () => input.map((value) => toString(value))
    });
};
