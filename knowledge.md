# @presource/core Knowledge

Core JavaScript/TypeScript utility library — the foundational layer for the entire presource ecosystem.

> **Last verified:** 2026-12-18 (full reconciliation against the post-fix tree — docs/issues 0001–0011 all resolved)
> **Package name:** `@presource/core`
> **Dependencies:** None (zero runtime deps)
> **Workspace consumers:** `@presource/utility`, `@presource/node`, `@presource/structure`, `@library/presource`, `@library/userfiction`, `@library/cloud`, `@presource/test`, `@reloaded/headless`, `@reloaded/material`, `@library/workflow`

---

## How to Update This File

1. Read `src/index.ts` to find current module exports
2. Each module is in its own directory under `src/`
3. Verify function signatures against source files
4. Update the "Last verified" date
5. Keep descriptions concise — focus on what each function DOES, not implementation details

---

## Index

### Type — Type Inspection & Dispatch
- [typeName](#typename) — Get lower-case constructor name
- [typeSwitch](#typeswitch) — Core type-based switch dispatcher
- [typeSwitchAsync](#typeswitchasync) — Async variant

### Is — Type Guards
- [isBoolean](#isboolean), [isBooleanTrue](#isbooleantrue), [isBooleanFalse](#isbooleanfalse), [isString](#isstring), [isNumber](#isnumber), [isObject](#isobject), [isFunction](#isfunction), [isPromise](#ispromise), [isInvalid](#isinvalid), [isValid](#isvalid), [isEmpty](#isempty)

### Conditions
- [ifTrue](#iftrue), [ifFalse](#iffalse), [ifThen](#ifthen)

### Boolean
- [booleanTrue](#booleantrue), [booleanPartialTrue](#booleanpartialtrue), [booleanPartialFalse](#booleanpartialfalse)

### String
- [stringCapitalize](#stringcapitalize), [stringSwitch](#stringswitch), [stringSwitchAsync](#stringswitchasync), [stringIncludes](#stringincludes), [stringReverse](#stringreverse)

### Array
- [arrayCreate](#arraycreate), [arrayEach](#arrayeach), [arrayEachAsync](#arrayeachasync), [arrayEnsures](#arrayensures), [arrayRequeue](#arrayrequeue), [arrayShuffle](#arrayshuffle), [arrayWrapper](#arraywrapper)

### Object
- [objectEach](#objecteach), [objectEachAsync](#objecteachasync), [objectEnsures](#objectensures), [objectExtract](#objectextract), [objectFilter](#objectfilter), [objectFlatten](#objectflatten), [objectHasKey](#objecthaskey), [objectMap](#objectmap), [objectMapKeys](#objectmapkeys), [objectMerge](#objectmerge), [objectObserve](#objectobserve), [objectPopulate](#objectpopulate), [objectProxy](#objectproxy), [objectRegistry](#objectregistry), [objectResolve](#objectresolve), [objectScan](#objectscan), [objectShuffle](#objectshuffle), [objectSwitch](#objectswitch), [objectTransform](#objecttransform), [objectTrigger](#objecttrigger), [objectUnflatten](#objectunflatten), [objectUpdate](#objectupdate), [objectAlias](#objectalias), [objectCreate](#objectcreate), [objectFill](#objectfill)

### Function
- [functionChain](#functionchain), [functionControl](#functioncontrol), [functionCurry](#functioncurry), [functionDelay](#functiondelay), [functionOptions](#functionoptions), [functionPipe](#functionpipe), [functionProxy](#functionproxy), [functionQueue](#functionqueue), [functionState](#functionstate)

### JSON
- [jsonComplete](#jsoncomplete), [jsonStringify](#jsonstringify), [jsonTable](#jsontable), [jsonUpdate](#jsonupdate)

### Data
- [dataClone](#dataclone), [dataList](#datalist)

### Loop
- [loopFor](#loopfor), [loopForAsync](#loopforasync), [loopWhile](#loopwhile), [loopUntil](#loopuntil)

### Number
- [numberEnsures](#numberensures)

### Promise
- [promiseCreate](#promisecreate)

### Script
- [scriptAsync](#scriptasync), [scriptChain](#scriptchain), [scriptPause](#scriptpause), [scriptResolve](#scriptresolve)

### Task
- [taskCompletion](#taskcompletion)

### To
- [toString](#tostring)

### Constants
- [EMPTY_STRING](#empty_string), [SPACE_STRING](#space_string), [NUMBERS_STRING](#numbers_string), [ALPHABET_STRING](#alphabet_string), [NULL_STRING](#null_string), [UNDEFINED_STRING](#undefined_string)

### Class
- [classConstructor](#classconstructor), [classCreate](#classcreate)

---

## Type — Type Inspection & Dispatch

### typeName
Returns the lower-case constructor name of a value (memoised per constructor via a WeakMap).

```ts
typeName('hello')     // 'string'
typeName(42)          // 'number'
typeName([1,2,3])     // 'array'
typeName(null)        // ''  — the '' sentinel, NOT 'null'
typeName(undefined)   // ''
typeName(Object.create(null)) // ''  — no constructor
```

**The `''` sentinel is shared** by `null`, `undefined`, null-prototype objects and anonymous-class
instances — `typeName` cannot distinguish them. `typeSwitch` routes constructor-less values to an
explicit `''` case key or to `default`; it never reroutes them to `null`.

### typeSwitch
Core utility — synchronous type-based switch with nested delegation helpers.

```ts
import { typeSwitch } from '@presource/core';

const result = typeSwitch(value, {
    string: (args) => args.string(),      // access as string
    number: (args) => args.number(),      // access as number
    object: (args) => args.object(),      // access as object
    array: (args) => args.array(),        // access as array
    default: () => 'unknown'
});
```

**Supported cases:** `string`, `number`, `boolean`, `object`, `array`, `function`, `undefined`, `null`,
`''` (constructor-less values), `default`.

**Args shape handed to every case handler:**
- `value` — the dispatch value for this level;
- `parentValue` — the value dispatched one level up (`undefined` at the top level);
- the **eight canonical delegation helpers** (`string`, `number`, `boolean`, `object`, `array`,
  `function`, `undefined`, `null`) — ALWAYS present whether the key is declared or not. Each
  re-dispatches the forwarded value through the normal match-or-`default` lookup, so an undeclared
  canonical name resolves through `default` (never throws) and a non-callable case value comes back
  raw like the top-level rule;
- one **extra helper per remaining declared case key** (custom type names such as `'date'`, plus
  `default` and `''`), dispatching straight to that key's case value.

Helpers capture `cases` lazily (case values are read when the helper is invoked, not when it is
built), so a handler that mutates `cases` between dispatch and a helper call sees the mutation.

### typeSwitchAsync
Async variant of `typeSwitch` — identical args shape (`value`, `parentValue`, the same canonical +
extra helpers) and identical routing; only the case-handler awaiting differs.

---

## Is — Type Guards

```ts
import { isBoolean, isString, isNumber, isObject, isFunction, isPromise, isInvalid, isValid, isEmpty } from '@presource/core';

isBoolean(true)      // true
isString('hello')    // true
isNumber(42)         // true
isObject({})         // true — constructor identity; Object.create(null) → false
isFunction(() => {}) // true — generators and async generators count too
isPromise(Promise.resolve()) // true — constructor === Promise
isInvalid(null)      // true
isValid('hello')     // true
```

- **isBooleanTrue / isBooleanFalse** are strict `value is true` / `value is false` type predicates
  (`src/is/boolean.ts`), so `if (isBooleanTrue(x))` narrows `x`.
- **isEmpty** contract: *empty = nothing meaningful to read.*
  - **true**: nullish (`null`/`undefined`, fast path — never depends on the typeSwitch bucket),
    `NaN`, blank strings (`''`/`'   '`), empty collections (`[]`, `{}`), and falsy values
    (`false`, `0n`) via the `!input` default branch. Recursive: `[[]]`/`{a:{b:[]}}` are empty;
    `[null]` is empty (nullish leaves count as empty).
  - **false**: `true`, `10n`, symbols, and every truthy non-special-cased value — `Date`, `Map`,
    `Set`, functions, Promises, Errors, class instances. **`0` stays `false`** (the isNaN rule for
    numbers is kept deliberately).
  - **Null-prototype objects are `false`** through `isEmpty` (they dispatch to `default` → `!input`),
    while `isEmptyObject(Object.create(null))` called directly answers by their own keys.
  - **isEmptyArray / isEmptyObject are null-safe**: nullish → `true` (no throw), wrong-shape input
    (e.g. a string to `isEmptyArray`) → `false` by rule.

---

## Conditions

### ifTrue / ifFalse
Invoke callback when value is truthy/falsy.

```ts
ifTrue(value, (v) => console.log('truthy:', v));
ifFalse(value, () => console.log('falsy'));
```

### ifThen
Recursive if-then construct.

```ts
ifThen(
    (callback) => isString(value) && callback(),
    () => console.log('is string')
);
```

---

## Boolean

### booleanTrue
Returns true only if ALL conditions are truthy.

### booleanPartialTrue
Returns true if ANY condition is truthy (recursive for nested objects).

### booleanPartialFalse
Returns true if ANY condition is falsy. Nested objects are judged by `booleanPartialTrue` — a
deliberate, documented contract (swapping in `booleanPartialFalse` would flip
`booleanPartialFalse({a:{b:true,c:true}})` from `false` to `true`).

---

## String

### stringCapitalize
Capitalizes a character position in every space-separated word. Negative indices are rebased
per word (each word counts from its own length, so `-1` never bleeds into the next word).

```ts
stringCapitalize('hello world', 0)  // 'Hello World'
stringCapitalize('hello world', -1) // 'hellO worlD'
stringCapitalize('ab cd ef', -2)    // 'Ab Cd Ef'
```

### stringSwitch
String-based switch/case dispatcher.

```ts
stringSwitch(value, {
    'active': () => 'green',
    'inactive': () => 'red',
    default: () => 'gray'
});
```

### stringSwitchAsync
Async variant of `stringSwitch` — same case matching, awaits the callback result.

### stringIncludes
Checks if any case keys appear as substrings. Return type is `Partial<{ [key in keyof T]: any }>`
— only the **matched** keys are present in the result.

```ts
const result = stringIncludes('hello world', {
    hello: () => 'greeting',
    world: () => 'location'
});
// result: { hello: 'greeting', world: 'location' }
```

### stringReverse
```ts
stringReverse('hello')  // 'olleh'
```

---

## Array

### arrayCreate
Creates an array: number = fixed length, callback = factory, nothing = empty. A number request
above `4294967295` (2³²−1) throws a named `TypeError`
(`arrayCreate: length <value> exceeds the maximum array length of 4294967295`) instead of
grinding through billions of pushes to hit the engine's `RangeError`.

### arrayEach / arrayEachAsync
Synchronous/async iteration with short-circuit on non-undefined return.

### arrayEnsures
Normalizes any value into an array.

### arrayRequeue
Rotates array by moving first element to end (mutates).

### arrayShuffle
Returns new shuffled array using Fisher-Yates (non-mutating).

### arrayWrapper
Creates a proxy-based array wrapper with chainable methods: `get`, `keys`, `is`, `count`, `select`, `each`, `random`, `remove`, `retain`.

- **`select(request)`** honors the full request union: `number` (exact index), `string` (the same
  keyword set as `keys` — an unknown keyword matches nothing), `boolean` (truthiness), `function`
  (user predicate), `array` (union of sub-criteria), and an omitted (nullish) request accepts
  everything. Any other request type throws a `TypeError` **at `select()` call time** (never a
  silent no-filter). Each call appends to a PRIVATE CLONE of the filter array — the parent wrapper
  is never narrowed.
- **`random` / `retain` are filter-aware** — they operate on the filtered view, like every sibling
  method.
- **`each` breaks only on an explicit `false`** returned by the callback; other return values
  (including a number from `push`) no longer short-circuit, so `.each(d => seen.push(d))` visits
  everything.
- **Calling the wrapper instance unwraps** — `wrapper(element)(...)` returns the (filtered) array.
- **`Params.w/e/c/i` are populated** (aliases of `wrapper`/`element`/`config`/`instance`) for custom
  extension callbacks.
- Extension-surface types are exported: `ExtendList`, `ExtendFunction`, `WrapperFunction`,
  `Returned`, `Params` (`Structure` stays private — the root barrel `export *`s two `Structure`s).

---

## Object

### objectEach / objectEachAsync
Synchronous/async iteration over own enumerable properties. A nullish `object` throws a named
`TypeError` (`<name>: object is null or undefined`, where `<name>` is the calling function's name).

### objectEnsures
Coerces any value to a plain object; a plain object is returned as-is — including
null-prototype objects, which are returned as-is too (not keyed `{ null: … }`).

### objectExtract
Extracts values using dot-notation paths with bracket indexing. A `number` request has no defined
semantics and always yields `undefined` (documented contract, not an unimplemented stub).

```ts
objectExtract({ a: { b: [1, 2] } }, 'a.b[0]')  // 1
```

### objectFilter
Returns new object with only truthy-callback properties.

### objectFlatten / objectUnflatten
Converts nested object to flat dot-separated keys and back.

### objectHasKey
Type-guard: checks if object has own property. A nullish receiver answers `false` (no throw);
null-prototype receivers use `Object.prototype.hasOwnProperty.call`.

### objectMap / objectMapKeys
Transforms values/keys while preserving the other.

### objectMerge
Deep-merges multiple objects recursively. **Documented reference contract**: when one side has no
mergeable object at a key, the incoming value is carried over **by reference** (mutating a nested
branch of the merged result can mutate a source). The top level is always a fresh object.

### objectObserve
Creates a reactive Proxy observer — every get/set fires a callback. **Reads are NOT side-effect
free**: the `get` trap materializes missing keys (and copies inherited keys onto the target), so
pure inspection mutates the observed object. Emitted event payloads stay snapshots.

### objectPopulate
Populates `referencedObject` with the values of `populationData`, **in place**, returning the
target (`Object.assign` flavour — existing keys are overwritten, symbol keys are skipped by the
`objectEach` walk). IMPLEMENTED — was a stub.

### objectProxy
Wraps object in a Proxy with configurable get/set interceptors, plus a **deleteProperty** trap.
`set` trigger return-value contract: `false` vetoes the write (strict-mode assignment throws);
`true` accepts AND performs the ordinary assignment; a non-boolean return is assigned as the new
value; nullish performs no default write (returns `true` without assigning).

### objectRegistry
Creates a polymorphic fluent accessor for key-value storage. Reads vs writes are decided by
**argument count**, so `undefined` IS storable: `accessor('k', undefined)` writes it.

### objectResolve
Resolves **function-valued properties**: each is invoked with the source object and its return
value is stored; every other value is copied by reference (template markers like `'{{b}}'` are
plain strings and survive untouched). The result is a fresh object (`Object.keys` order, input
never mutated, symbol keys skipped). IMPLEMENTED — was a stub.

### objectScan
Deep recursive scan with replacement support. The callback's `path` is a per-level copy — mutating
it never leaks into the recursion (child paths are rebuilt from the pristine internal path), and a
replaced subtree stops recursion.

### objectShuffle
Returns new object with shuffled key order.

### objectSwitch
Switch-case over object keys. A self-reloop (`params.<matchedKey>()`) routes to the `default`
fallback instead of recursing without a base case.

### objectTransform
Iterative transform with dependency resolution.

### objectTrigger
Invokes trigger callbacks for matching keys. An **object** return is merged into the output; an
**array** return is assigned to the key (both survive); other returns are dropped (documented rule
in the JSDoc).

### objectUpdate
Shallow overwrite — mutates and returns for chaining. A `null`/`undefined` update source is a
silent no-op that returns the target unchanged (no throw).

### objectAlias
Creates a proxy where alias keys resolve to real keys. Own-key resolution is honored even when the
target is `''` — an empty-string alias addresses the `''` property, it no longer degrades to
identity. Nullish maps throw eagerly at construction.

### objectCreate
Creates object from key spec and value source.

### objectFill
Adds missing properties from fill into the target (**mutating** it) and returns a shallow copy —
caller's result and mutated input are two different objects sharing every nested value
(documented contract).

---

## Function

### functionChain
Creates a chainable fluent API. `.prop = x` no longer throws — the `set` trap returns the chain
function and the user callback never fires on `set`. A deferred pending callback now fires with
the current invocation's arguments forwarded **individually** (`params` matches every other
callback payload); a deferred flush triggered by a following `.get` fires with no arguments
(`params: []`).

### functionControl
Creates a callable proxy where property access delegates to callback. The excluded-property list
(`name`, `prototype`, `displayName`) is fixed and not configurable (decided contract); symbol keys
are intercepted, assignments bypass the callback.

### functionCurry
Curries a multi-argument function (one arg at a time). Fires at `args.length >= fn.length`, so
over-applied calls fire too; `fn.length` ignores rest/defaulted parameters.

### functionDelay
Wraps `setTimeout` with self-rescheduling. The callback receives `{ delay(time) }`, and
`delay(time)` RETURNS the fresh timer's handle — a self-rescheduling chain stays cancellable from
outside (the old dropped-handle gap is fixed).

### functionOptions
Creates extensible composable options with parent inheritance.

### functionPipe
Composes functions left-to-right.

### functionProxy
Wraps a function with Proxy to intercept call, get, set. A property read that is never followed by
a call leaves its key attached (the next call runs under that key) — documented as the decided
staleness contract `functionChain` relies on; each factory call owns its own state (no cross-proxy
sharing).

### functionQueue
Sequential function queue with lifecycle listeners (`on.execute`/`on.complete`). **Reusable**:
`busy` lives on `memory` and is released on every drain path. `memory` exposes `{ queue, on,
busy }` (deliberate escape hatch — tests and `scriptChain` rely on it). `.kill()` is silent — no
`complete` fires — and the queue stays usable (a killed queue's deferred pass does not fire
`complete`; the next enqueue releases it). `null`/`undefined` entries are shifted and skipped
without throwing or stalling (delay peek is null-safe). Items are enqueued synchronously and
batched through a deferred pass.

### functionState
React-inspired state management for functions — tracks dependencies, auto-re-executes dependents.
**Async slots work**: an async function input is awaited, reads performed inside it register
dependencies per-run (identity-based records survive interleaved async runs), and dependents
refresh through their own reads.

---

## JSON

### jsonComplete
Completes a partially-typed JSON fragment into valid JSON: closes unclosed strings, adds `:""`
for bare keys, removes trailing commas, closes open brackets/braces in reverse order. Already-valid
input is parsed and returned directly; impossible input (e.g. empty string) returns `undefined`.

### jsonStringify
JSON stringification with type-aware delegation. Top-level `undefined`, `Symbol` and function
values serialize to the **string** `'undefined'` (JSON.stringify's `undefined` is coerced, so the
declared `string` return type holds). Circular references throw (V8 message); deep paths are
tracked.

### jsonTable
In-memory JSON table with O(1) CRUD. Supports dynamic id fields, closest-match find, upsert add, swap-delete.

### jsonUpdate
Recursive deep-merge of JSON values. Arrays merge by index, objects by key. **In-place contract**:
the merged value is the **mutated** `primaryObject`, and keys/elements the secondary introduces are
aliased from the secondary (documented — it does not clone first).

---

## Data

### dataClone
Deep clone with **cycle support** (per-call WeakMap cache; a cyclic object clones into a cyclic
copy, `copy.self === copy`, and a source object reached twice collapses to one cloned instance).
Cloned with own prototype: arrays (sparse holes preserved), plain objects, class instances,
null-prototype objects, `Date`, `RegExp`, `Map`, `Set`, and boxed primitives. Own ENUMERABLE keys —
string AND symbol — are copied; enumerable getters are invoked once and their value cloned;
non-enumerable own props are dropped. **By-reference leaves**: functions, symbols, bigints and
`WeakMap`s stay shared (documented contract).

### dataList
Creates an observable wrapper around a plain object with per-field callbacks. Deletes work
(`deleteProperty` trap is wired through `objectProxy`); callback paths stringify every segment, so
symbol keys no longer throw mid-write (`String(symbol)`).

---

## Loop

### loopFor / loopForAsync
Synchronous/async count-driven for-loop with short-circuit. Returns the breaking return value
(`undefined` when the loop runs out of iterations); the breaking iteration's `index`/`count` are
frozen where the search stopped.

### loopWhile
While-loop abstraction — continues while condition returns true. **Returns the breaking
return value** (any non-`undefined` return, including falsy `0`/`''`/`false`, is stored first and
then handed back); `undefined` when the condition runs out.

### loopUntil
Until-loop abstraction — runs until condition returns true. Same contract as `loopWhile` (returns
the break value). **Pre-checked**: `loopUntil(() => true, cb)` runs the callback ZERO times.

All three payload types are public under qualified names via the loop barrel: `ForArgument`,
`ForCallback`, `ForStructure`, `ForStructureAsync`, `UntilArgument`, `UntilCondition`,
`UntilCallback`, `WhileArgument`, `WhileCondition`, `WhileCallback`.

---

## Script

### scriptAsync
Async task runner with concurrent execution and bounded auto-retry. No `configs` parameter (the
unused one was removed). Returning `false` **or rejecting** is the retry signal; retries are
bounded (5 passes including the initial one), after which the task is marked permanently failed
and drops out of the pending set. A `shouldContinue` guard returning `false` **or rejecting**
kills the run — the rejection is never retried. `process()` **always settles** — no path hangs,
and no rejection (task or guard) escapes as an unhandled rejection.

### scriptChain
Sequential callback relay — object keys become enqueueable methods. The returned accessor is
**genuinely awaitable**: a non-enumerable `then` forwards to the current run's relay, so
`await chain` and `await chain.step()` behave identically; an empty chain resolves immediately.
Each trigger call still returns the run's awaitable relay.

### scriptPause
Returns a promise that resolves after N milliseconds.

### scriptResolve
Polling/retry — repeatedly calls callback until valid value or retries exhausted.

---

## Task

### taskCompletion
Bounded-concurrency async task queue with completion tracking.

---

## Number

### numberEnsures
Coerces any value into a valid number (unary `+`); falsy inputs and `NaN` results become `0`.

---

## Promise

### promiseCreate
Creates a Promise and exposes its `resolve`/`reject` on a control object, so external code can
settle it later. The engine behind `scriptChain`'s per-run relay.

---

## To

### toString
Converts values to strings. Zero args → `''`; one arg → type-aware single string (objects/arrays
and constructor-less values — null-prototype objects, anonymous-class instances — are
JSON-stringified, so `toString(Object.create(null))` is `'{}'`; null/undefined are sentinel
strings); two or more args → an **array** of strings (never joined). The overloaded signature
declares this truth: single-value forms type as `string`, the multi-value form as
`string | string[]`.

---

## Constants

```ts
EMPTY_STRING    // ''
SPACE_STRING    // ' '
NUMBERS_STRING  // '0123456789'
ALPHABET_STRING // 'abcdefghijklmnopqrstuvwxyz'
NULL_STRING     // 'null'
UNDEFINED_STRING // 'undefined'
```

---

## Class

### classConstructor
Returns the constructor function of a class instance (instance-in → constructor-out). The
`ClassConstructor` signature type is exported.

### classCreate
Dynamically creates a class from an object shape. The `ClassCreate` signature type is exported.
Reference defaults declared in the shape are NOT cloned — all instances share them.

---

## Coverage note

`vitest.config.ts` excludes `src/**/index.ts` and `src/index.ts` from coverage, so the ≈120
barrel assertions in the suite contribute 0% to the reported figure — the barrels ARE tested
(`src/index.test.ts` + one `index.test.ts` per module); the exclusion only keeps the figure
honest about runtime statements. All four metrics (lines/statements/functions/branches) carry
100% thresholds package-wide, so `yarn vitest run --coverage` exits non-zero on any regression.
