/**
 * Asynchronous type-switch utility.
 *
 * Inspects the runtime type of a value and dispatches to a matching
 * case callback. Each matched callback receives an `args` object with the
 * dispatch value (`value`), the parent dispatch value (`parentValue` -
 * `undefined` at the top level), the eight canonical delegation helpers
 * (always present, match-or-`default` routing) and one extra helper per
 * remaining declared case key (forced routing), exactly as ./switch.ts - the
 * only difference is that handlers and helpers are awaited. This is the async
 * counterpart of {@link typeSwitch}.
 *
 * PERF NOTES: same measurements as ./switch.ts (lazy accessor / lazy-proxy args
 * are slower than this eager build; a non-callable case returns without building
 * args at all; the nested helpers come from the module-level factory). The nested
 * helpers stay promise-returning so they compose with `await` like before.
 */

import { typeName } from './name';
import { objectHasKey } from '../object/has';
import { isFunction } from '../is/function';

/**
 * Signature for the async type-switch function.
 * @template T - The type of the value being inspected.
 */
export type TypeSwitchAsync = <T>(unknown: T, cases: Cases<T>) => Promise<any>;

/**
 * Mapping from type-name keys to handler callbacks.
 * Each key corresponds to a constructor name (e.g. "string", "number",
 * "object", "array", "boolean", "null", "undefined", "function").
 * The `default` key is used when no other key matches.
 * @template T - The type of the value being inspected.
 */
type Cases<T> = {
  // Default Case. Trigger when Nothing Else Matches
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
 * Each property is an async callback that re-dispatches the provided value.
 * `parentValue` carries the value dispatched one level up (0007 proposal 3);
 * it is data, not a helper.
 *
 * As in ./switch.ts, the runtime helpers are the eight canonical type names
 * ALWAYS plus one extra per remaining declared case key (pinned in
 * src/type/switchAsync.test.ts).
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

/** Standard async callback that an individual nested helper invokes. */
type Callback = (value?: any) => Promise<any>;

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
 * or not `cases` declares them (0007 proposal 1). Same fixed order as ./switch.ts.
 */
const NESTED_KEYS = ['string', 'number', 'boolean', 'object', 'array', 'function', 'undefined', 'null'];

/**
 * Builds one nested async delegation helper.
 *
 * Module-level factory (see ./switch.ts for the measurement): every helper shares
 * a single function object. The helper captures `cases` + `parentValue` and
 * dispatches lazily through the same match-or-`default` logic as a top-level
 * call (canonical helper: routed by the forwarded value's own type; forced
 * helper: routed to `forcedName` directly). A non-callable case value comes back
 * raw, matching the top-level rule (0007 proposals 1-4).
 *
 * @param cases - The cases object the helper re-dispatches into.
 * @param parentValue - The value dispatched one level up, handed to the nested
 *                      dispatch as `args.parentValue`.
 * @param forcedName - Optional declared key to dispatch to directly.
 * @returns The `args[key]` async callback.
 */
const createNestedCallback = (cases: any, parentValue: any, forcedName?: string): Callback =>
    // `dispatch` is async, so the helper keeps returning a promise like the original.
    (val: any) => dispatch(val, cases, parentValue, forcedName);

/**
 * Performs one dispatch level: resolve the case name (or use `forcedName`),
 * pick the matching handler (falling back to `default`), build the args object
 * and invoke it. A non-callable match (including the no-match-no-default case)
 * is returned as-is without building args; the surrounding `async` wraps it.
 *
 * @param input - The value whose type will be inspected.
 * @param cases - The cases object to dispatch into.
 * @param parentValue - The value dispatched one level up (`undefined` at top level).
 * @param forcedName - Optional declared key to dispatch to directly.
 * @returns The awaited result of the matched case.
 */
const dispatch = async (input: any, cases: any, parentValue: any, forcedName?: string): Promise<any> => {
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

  // Invoke the matched handler and await its result.
  return await caseFunction(args);
};

/**
 * Performs an asynchronous type switch on the given value.
 *
 * Determines the runtime type name of `input`, looks up the
 * corresponding handler in `cases`, and invokes it with an `args`
 * object containing the dispatch value, the parent value and the nested
 * delegation helpers. If the matched case is a function it is awaited;
 * otherwise the raw value is returned directly.
 *
 * @template T - The type of the value being inspected.
 * @param input  - The value whose type will be inspected.
 * @param cases  - An object mapping type names to handler callbacks.
 * @returns The result of the matched case handler, wrapped in a promise.
 */
export const typeSwitchAsync: TypeSwitchAsync = (input, cases) => dispatch(input, cases, undefined);
