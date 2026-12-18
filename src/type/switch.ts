/**
 * Synchronous type-switch utility.
 *
 * Inspects the runtime type of a value and dispatches to a matching
 * case callback. Each matched callback receives an `args` object carrying:
 * - `value` - the dispatch value for this level;
 * - `parentValue` - the value dispatched one level up (`undefined` at the top
 *   level), so a nested handler can read both the forwarded and the parent value
 *   (0007 proposal 3);
 * - one canonical delegation helper per documented type name (`string`,
 *   `number`, `boolean`, `object`, `array`, `function`, `undefined`, `null`),
 *   ALWAYS present whether the key is declared or not (0007 proposal 1): each
 *   re-dispatches the forwarded value through the normal match-or-`default`
 *   lookup, so an undeclared type name resolves through `default` instead of
 *   throwing, and a non-callable case value comes back raw like the top-level
 *   rule (0007 proposals 1 + 4);
 * - one extra helper per remaining declared case key (custom type names such as
 *   `'date'`, plus `default` and `''`), which dispatch straight to that key's
 *   case value regardless of the forwarded value's type, preserving the custom
 *   key extensibility the pattern is built on (0007 proposal 2).
 *
 * Case keys resolve from the value's runtime type name; `null` / `undefined`
 * answer directly, and a constructor-less value (`''`, e.g. a null-prototype
 * object or an anonymous-class instance) is looked up under the `''` key and
 * otherwise falls to `default` - it is never rerouted to `null` (0006 option B).
 *
 * For the async variant see {@link typeSwitchAsync}.
 *
 * PERF NOTES:
 * - The args object is built eagerly with a plain loop. Lazy variants were tried
 *   and measured SLOWER, so do not re-introduce them: `Object.defineProperty`
 *   accessors per key (~0.63x) and a lazy `Proxy` + module-level traps
 *   (0.07x-0.12x once a handler spreads the args, because a proxy spread costs
 *   one `ownKeys` + one `getOwnPropertyDescriptor` + one `get` trap call per key
 *   plus the seal materialisation).
 * - A non-callable case returns without building args at all (the handler can
 *   never observe the object): ~1.5x for small case maps, ~3.5x for large ones.
 * - Each nested helper comes from the module-level `createNestedCallback`
 *   factory rather than a closure created in the loop body: same object, ~1.1x-
 *   1.5x faster on the nested / spread paths because the closures share one
 *   function object. Helpers capture `cases` lazily (they read case values only
 *   when invoked), so a `cases` object with GETTER values is read exactly once
 *   per matched function key and never for the other keys (the pre-0007 build
 *   read the matched key twice and every other key once). Side effect: a handler
 *   that mutates `cases` between dispatch and a helper call now sees the
 *   mutation, where the old build-time capture froze the handler.
 * - `typeName` is skipped entirely for `null` / `undefined` inputs and is itself
 *   constructor-cached (see ./name.ts).
 */
import { typeName } from './name';
import { objectHasKey } from '../object';
import { isFunction } from '../is';

/**
 * Mapping from type-name keys to handler callbacks.
 * Each key corresponds to a constructor name (e.g. "string", "number",
 * "object", "array", "boolean", "null", "undefined", "function").
 * The `default` key is used when no other key matches.
 * @template T - The type of the value being inspected.
 */
type Cases<T> = {
    default?: (args: { value: T } & Nested) => any;
    undefined?: (args: Nested) => any;
    null?: (args: Nested) => any;
    // The '' key catches constructor-less values (null-prototype objects,
    // anonymous-class instances): their resolved name is '' (0006 option B), so
    // an explicit '' entry wins and anything else falls through to `default`.
    ''?: (args: Nested) => any;
    string?: (args: { value: string } & Nested) => any;
    number?: (args: { value: number } & Nested) => any;
    array?: (args: { value: any[] } & Nested) => any;
    boolean?: (args: { value: boolean } & Nested) => any;
    object?: (args: { value: { [key: string]: any } } & Nested) => any;
    function?: (args: { value: (...args: any[]) => void } & Nested) => any;
};

/**
 * Nested delegation helpers injected into each case callback's `args`.
 * Each property is a sync callback that, when called, re-dispatches the provided
 * value. `parentValue` carries the value dispatched one level up (0007 proposal
 * 3); it is data, not a helper.
 *
 * At runtime the injected helpers are the eight canonical type names ALWAYS
 * (match-or-`default` routing) plus one extra per remaining declared case key
 * (forced routing to that key), pinned in src/type/switch.test.ts.
 */
type Nested = {
    parentValue: any;

    default: Callback;

    number: Callback;

    string: Callback;

    boolean: Callback;

    object: Callback;

    undefined: Callback;

    null: Callback;

    array: Callback;

    function: Callback;
};

/** Standard sync callback that an individual nested helper invokes. */
type Callback = (value?: any) => any;

/**
 * Signature for the synchronous type-switch function.
 * @template T - The type of the value being inspected.
 */
type TypeSwitch = <T>(value: T, cases: Cases<T>) => any;

/**
 * Resolves the case key for `input`.
 *
 * `null` / `undefined` never have a constructor, so their names are answered
 * without touching `typeName` at all; every other value goes through the
 * constructor-cached {@link typeName}.
 *
 * @param input - The value whose case key is needed.
 * @returns The type name used to look the case up. A constructor-less value
 *          (`''`) is returned as `''` and routes through the `''` key /
 *          `default` - it is deliberately NOT rerouted to `'null'` (0006 option B).
 */
const resolveCaseName = (input: any): string => {
    if (input === undefined) return 'undefined';
    if (input === null) return 'null';
    return typeName(input);
};

/**
 * Canonical type names that ALWAYS receive a nested delegation helper, whether
 * or not `cases` declares them (0007 proposal 1). Declaration order is fixed so
 * `Object.keys(args)` is deterministic: `value`, `parentValue`, then these,
 * then the remaining declared keys in `cases` order.
 */
const NESTED_KEYS = ['string', 'number', 'boolean', 'object', 'array', 'function', 'undefined', 'null'];

/**
 * Builds one nested delegation helper.
 *
 * The factory is module-level on purpose: every helper then shares a single
 * function object instead of a closure created inside the `for` body. The
 * helper captures `cases` + `parentValue` and dispatches lazily, so it routes
 * through the same match-or-`default` logic as a top-level call:
 * - no `forcedName`: the forwarded value is dispatched BY ITS OWN TYPE
 *   (canonical helper, 0007 proposal 1);
 * - `forcedName` set: dispatch targets that key directly regardless of the
 *   forwarded value's type (extra declared key such as `'date'` or `default`,
 *   0007 proposal 2).
 * A non-callable case value comes back raw, matching the top-level rule
 * (0007 proposal 4).
 *
 * @param cases - The cases object the helper re-dispatches into.
 * @param parentValue - The value dispatched one level up, handed to the nested
 *                      dispatch as `args.parentValue`.
 * @param forcedName - Optional declared key to dispatch to directly.
 * @returns The `args[key]` callback.
 */
const createNestedCallback = (cases: any, parentValue: any, forcedName?: string): Callback =>
    (val: any) => dispatch(val, cases, parentValue, forcedName);

/**
 * Performs one dispatch level: resolve the case name (or use `forcedName`),
 * pick the matching handler (falling back to `default`), build the args object
 * and invoke it. A non-callable match (including the no-match-no-default case)
 * is returned as-is without building args.
 *
 * @param input - The value whose type will be inspected.
 * @param cases - The cases object to dispatch into.
 * @param parentValue - The value dispatched one level up (`undefined` at top level).
 * @param forcedName - Optional declared key to dispatch to directly.
 * @returns The result of the matched case.
 */
const dispatch = (input: any, cases: any, parentValue: any, forcedName?: string): any => {
    const name = forcedName === undefined ? resolveCaseName(input) : forcedName;

    // Pick the matching case handler, falling back to `default`
    const caseFunction = objectHasKey(cases, name) ? cases[name] : cases.default;

    // A non-callable case never receives the args object, so it is not built at all.
    if (!isFunction(caseFunction)) return caseFunction;

    // Build the args object: the dispatch value, the parent value (0007 proposal 3),
    // then the canonical helpers, then one extra helper per remaining declared key.
    const args: any = { value: input, parentValue };
    for (const key of NESTED_KEYS) args[key] = createNestedCallback(cases, input);
    // `Object.keys` widens the declared case keys to `string`; reading through this
    // record view is a compile-time-only alias of the same object.
    const caseHandlers: Record<string, any> = cases;
    for (const key of Object.keys(cases)) {
        // Canonical keys are already present; only extra declared keys ('date',
        // 'default', '', custom names) get their own forced-routing helper.
        if (!objectHasKey(args, key)) args[key] = createNestedCallback(caseHandlers, input, key);
    }

    // Invoke the matched handler with the fully populated args object.
    return caseFunction(args);
};

/**
 * Performs a synchronous type switch on the given value.
 *
 * Determines the runtime type name of `input`, looks up the
 * corresponding handler in `cases`, and invokes it with an `args`
 * object containing the dispatch value, the parent value and the nested
 * delegation helpers. If the matched case is a function it is called
 * synchronously; otherwise the raw value is returned directly.
 *
 * @template T - The type of the value being inspected.
 * @param input - The value whose type will be inspected.
 * @param cases - An object mapping type names to handler callbacks.
 * @returns The result of the matched case handler.
 */
export const typeSwitch: TypeSwitch = (input, cases) => dispatch(input, cases, undefined);
