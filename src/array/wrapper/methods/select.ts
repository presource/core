/**
 * Wrapper `select` method implementation.
 *
 * Appends a new predicate to a PRIVATE CLONE of the wrapper configuration's filter
 * list so that later reads see only the matching elements. The array itself is never
 * filtered in place; a new wrapper instance is returned for chaining. The request
 * union is honored in full: number (exact index), string (keys.ts keyword set),
 * boolean (truthiness), function (user predicate), array (union of sub-criteria),
 * and an omitted (null/undefined) request accepts everything. Any other request
 * type throws at select() time — it is never silently treated as "no filter".
 */

import { Params } from '..';
import { arrayEach } from '../../each';
import { isInvalid } from '../../../is';
import { stringSwitch } from '../../../string';
import { typeName, typeSwitch } from '../../../type';

/** Primitive and nullish types accepted as filter values. */
type Possible = string | boolean | number | null | undefined;

/**
 * Argument object handed to filter callbacks — the arrayEach iteration context
 * (src/array/each.ts getParams): the live index/value plus the pass state.
 */
type Arguments = {
    /** The index of the current element. */
    index: number;
    /** The value of the current element. */
    value: any;
    /** The length the pass started with. */
    length: number;
    /** The value the outer arrayEach callback last returned. */
    result: any;
    /** The outer arrayEach callback. */
    callback: (...args: any[]) => any;
};

/** A compiled filter predicate: true keeps the element, false drops it. */
type Predicate = (data: Arguments) => boolean;

/** Custom filter callback that returns true to include an element. */
type FilterCallback = (args: Arguments, params: Params) => boolean;

/** The request type: a single value, an array of values, or a callback. */
type Request = Possible | Possible[] | FilterCallback;

/**
 * Signature for the select method handler.
 */
type SelectFunction = (params: Params, request: Request) => any;

/** Shared accept-everything predicate (omitted request). */
const alwaysMatch: Predicate = () => true;

/** Shared never-match predicate (unknown keyword; keys.ts semantics). */
const neverMatch: Predicate = () => false;

/**
 * Compiles one string keyword into a predicate, sharing the exact keyword set of
 * `keys.ts` (valid/invalid/odd/even — keys.ts:97-118). An unknown keyword ('all',
 * 'bogus', '') compiles to a never-matching predicate, matching keys.ts's pinned
 * "unknown keyword contributes nothing" rule (stringSwitch has no `default` there).
 *
 * @param keyword - The keyword to compile.
 * @returns The compiled predicate.
 */
const keywordPredicate = (keyword: string): Predicate => {
    // Matched case: invoked with the stringSwitch args object, returns the inner
    // predicate. No match (and no default): stringSwitch yields undefined.
    const match = stringSwitch(keyword, {
        valid: () => (data: Arguments) => !isInvalid(data.value),
        invalid: () => (data: Arguments) => isInvalid(data.value),
        odd: () => (data: Arguments) => data.index % 2 !== 0,
        even: () => (data: Arguments) => data.index % 2 === 0
    });
    return match || neverMatch;
};

/**
 * Compiles one array sub-criterion. Only number/string/boolean are supported here
 * (the old implementation destructured string/boolean helpers the outer switch never
 * declared, producing a lazy TypeError; 0005 gap 3). Anything else throws a named
 * error at compile time — loud and immediate, never silently "filter nothing".
 *
 * @param criterion - The sub-criterion to compile.
 * @returns The compiled predicate for this criterion.
 */
const criterionPredicate = (criterion: any): Predicate =>
    typeSwitch(criterion, {
        // Number: match by exact index
        number: ({ value }) => (data: Arguments) => value === data.index,
        // String: the keys.ts keyword set (same compiler as the top-level string case)
        string: ({ value }) => keywordPredicate(value),
        // Boolean: truthiness match (`value === !!element`, keys.ts boolean semantics)
        boolean: ({ value }) => (data: Arguments) => !!data.value === value,
        // Unsupported sub-criterion type: fail loudly, naming the runtime type
        default: ({ value }) => {
            throw new TypeError(`arrayWrapper select: unsupported array criterion type '${typeName(value)}'`);
        }
    });

/**
 * Compiles a whole request into one predicate. Runs at select() CALL time (the
 * returned closure is what gets pushed into the filter), so type errors surface
 * immediately instead of lazily at the next get()/each() read.
 *
 * @param request - The raw filter request.
 * @param params - The wrapper params, handed to user predicate callbacks.
 * @returns The compiled predicate.
 */
const compileRequest = (request: any, params: Params): Predicate =>
    typeSwitch(request, {
        // Omitted request: accept every element. (`default` used to give this
        // treatment to EVERY unsupported type — 0005 gap 2 — it now throws.)
        null: () => alwaysMatch,
        undefined: () => alwaysMatch,
        // Number: match by exact index
        number: ({ value }) => (data: Arguments) => value === data.index,
        // Boolean: truthiness match
        boolean: ({ value }) => (data: Arguments) => !!data.value === value,
        // String keyword: keys.ts keyword set; unknown keyword matches nothing
        string: ({ value }) => keywordPredicate(value),
        // Function: user predicate over the iteration context + wrapper params.
        // The cast recovers FilterCallback from typeSwitch's `void`-returning
        // function signature; the truthiness wrap keeps non-boolean returns deterministic.
        function: ({ value }) => {
            const predicate = value as unknown as FilterCallback;
            return (data: Arguments) => !!predicate(data, params);
        },
        // Array: union of sub-criteria, each compiled eagerly so an unsupported
        // criterion throws here, at select() time
        array: ({ value: values }) => {
            const criteria: Predicate[] = [];
            // Block body: a bare push (returns a number) would short-circuit arrayEach
            arrayEach(values, ({ value: criterion }) => {
                criteria.push(criterionPredicate(criterion));
            });
            return (data: Arguments) =>
                // Short-circuit on the first matching criterion. arrayEach hands
                // the callback the iteration CONTEXT, hence the destructure.
                !!arrayEach(criteria, ({ value: criterion }) => {
                    if (criterion(data)) return true;
                });
        },
        // Unsupported request type: fail loudly, naming the runtime type
        default: ({ value }) => {
            throw new TypeError(`arrayWrapper select: unsupported request type '${typeName(value)}'`);
        }
    });

/**
 * Creates a new wrapper that applies an additional filter.
 *
 * The predicate is appended to a CLONE of the existing config filters, so
 * multiple `select` calls compose (AND) without ever narrowing the parent
 * wrapper or a caller-supplied `config.filter` array. The underlying array is
 * not mutated.
 *
 * Request union (all honored): `number` matches by index, `string` by keys.ts
 * keyword (valid/invalid/odd/even; unknown keyword matches nothing), `boolean`
 * by truthiness, `function` is invoked as `request(data, params)`, `array`
 * unions its number/string/boolean sub-criteria, and `null`/`undefined` accept
 * everything. Any other request type throws a TypeError naming the type.
 *
 * @param params - The wrapper parameter object.
 * @param request - The filter criteria: a value, array of values, or callback.
 * @returns A new wrapper instance over the SAME element array, with the extra filter applied.
 */
export const selectFunction: SelectFunction = (params, request) => {
    const { wrapper, element, config } = params;

    // Clones the inherited filter list: the push below extends this private copy
    // only, so a derived select() narrows the child wrapper — never the parent's
    // config array, and never a caller-supplied array (0005 gap 1).
    const filter = [...(config.filter || [])];

    // Compile NOW: an unsupported request type throws at select() time, and the
    // stable predicate closure is what the filter list stores.
    filter.push(compileRequest(request, params));

    // Create a fresh wrapper with the extended (private) filter config
    return wrapper(element, { ...config, filter });
};