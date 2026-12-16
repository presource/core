# 0011 - Cross-cutting review list: signature drift, doc drift, type-contract losses, `TODO` inventory

> **Status:** Open — for the package owner to triage
> **Severity:** Review list
> **Area:** cross-cutting (`src/**`, `knowledge.md`, `vitest.config.ts`)
> **Date opened:** 2026-11-04

> 2026-11-28 — trimmed: claims resolved by the November 2026 passes were removed at the owner's direction; pre-trim text is in git history.

Findings from the 2026-11-04 review pass that are not module-level bugs:
signatures that lie about return values, `knowledge.md` statements the
implementation contradicts or leaves incomplete, public types that never reach a
consumer, and the complete inventory of `TODO: pending` markers. All of it is
pinned or named in the test suite, so any action below shows up as a reviewable
diff.

Priority vocabulary: **P1** — a consumer or a future maintainer is actively
misled; **P2** — worth scheduling; **P3** — tidy-up.

## Signature and return-type drift (P1)

| P | Item | Evidence | Suggested action |
|---|---|---|---|
| P1 | `toString` is declared `(…input: any[]) => string` but returns **`string[]`** for two or more arguments. The package's own TODO says so; consumers written against the signature will assign an array to a `string`. | `src/to/string.ts:18` (signature), `:34` (TODO), `:36` (`input.map(…)`); pinned in `src/to/string.test.ts` and `src/to/index.test.ts` | Split into `toString(value)` and `toStringAll(…values): string[]`, or change the return type to `string \| string[]`. |
| P1 | `jsonStringify` is declared `(item: any) => string` but returns `undefined` (not a string) for a top-level `undefined`, `Symbol` or function — it forwards `JSON.stringify`'s behavior. | `src/json/stringify.ts:52` (signature), `:57,87` (replacer returns `undefined`); pinned in `src/json/stringify.test.ts` | Return `string` by coercing the `undefined` cases (`?? 'undefined'`) — a behavior change — or type it `string \| undefined`. |
| P1 | `isBooleanTrue` / `isBooleanFalse` are documented as strict checks but do not narrow: no `value is true` / `value is false` predicate, so `if (isBooleanTrue(x))` leaves `x` as `any`. Two TODOs already ask for it. | `src/is/boolean.ts:25-26,34-35` | Add the predicates — pure type change, no runtime risk. |
| P2 | `stringIncludes`'s `Structure` return type is `{ [key in keyof T]: any }` (every case key present) while the function only emits the **matched** keys. | `src/string/includes.ts:55` (TODO), `:56-67`; pinned by the "unmatched keys absent" case in `src/string/includes.test.ts` | Type it `Partial<{ [key in keyof T]: any }>` and close the TODO. |
| P2 | `array/wrapper/index.ts`'s `Params` type declares the `w`/`e`/`c`/`i` aliases, and the get trap never populates them — a custom extension receives `undefined` for all four. | `src/array/wrapper/index.ts:38-44` vs `:125-130`; pinned in `src/array/wrapper/index.test.ts` (`aliases → undefined`) | Part of [0005](./0005-array-wrapper-filter-sharing.md) (the wrapper `w`/`e`/`c`/`i` aliases) — delete or implement. |
| P3 | `functionControl`'s excluded-property list is hard-coded (`name`, `prototype`, `displayName`) and not configurable, and Symbol keys *are* intercepted while assignments bypass the callback entirely. | `src/function/control.ts:38` (TODO); pinned in `src/function/control.test.ts` | Make the exclusion list an option, or document it as fixed. |
| P3 | `functionCurry` fires only when `args.length === fn.length`, so over-application never fires and `(...rest)`/default-parameter functions are effectively uncurriable. Documented by a TODO, surprising in practice. | `src/function/curry.ts:29` (TODO), `:31`; matrix pinned in `src/function/curry.test.ts` | Use `args.length >= fn.length`, or document "arity-exact only". |
| P3 | `functionProxy` keeps one `throughGetQuery`/`currentKey` closure **per factory call** — proxies built from different calls do not share state, and a read on proxy B cannot attach a key to a call made on proxy A — but a property read that is never followed by a call leaves `currentKey` stale, so the next call on that proxy is made under the previous read's key. | `src/function/proxy.ts:35-40`; the no-cross-proxy-sharing behavior is pinned in `src/function/proxy.test.ts:103` | Clear `currentKey` when a read is superseded, and pin the stale-key case. |
| P3 | `functionChain` has no `set` case, so `chain.x = 1` throws ("'set' on proxy: trap returned falsish"), and `pending.callback()` is invoked with no arguments on `.get` while it receives `params` elsewhere. | `src/function/chain.ts:87,106` (TODO); pending-callback payloads pinned in `src/function/chain.test.ts` | Add a `set` case (or make the proxy target writable) and unify the pending call signature. |
| P3 | `functionDelay` returns the **initial** timer handle, but a callback that re-schedules itself replaces the stored handle and only the first one escapes, so the self-reschedule handle is dropped and that later timer cannot be stopped from outside. | `src/function/delay.ts:16-21` (the initial handle is returned), `:30` (the re-scheduled handle is dropped); reschedule behavior pinned in `src/function/delay.test.ts` | Return the current handle on each re-schedule (breaking), or a `{ cancel() }` controller. |
| P3 | `scriptAsync`'s `configs` parameter is typed `{}` and never read. | `src/script/async.ts:19` (TODO) | Remove the parameter or implement it; it is public surface. |

## `knowledge.md` drift (P1)

`knowledge.md` is the file agents and consumers read first; every item below is a
statement in it that the implementation contradicts or leaves incomplete. All
fixes are documentation unless a linked issue says otherwise.

| Item | `knowledge.md` says | Implementation does | Action |
|---|---|---|---|
| `typeName` | `typeName(null)` → `'null'`, `typeName(undefined)` → `'undefined'` (`knowledge.md:90-91`) | both return `''` (`src/type/name.ts:34`); `typeSwitch` guesses the difference afterwards (`src/type/switch.ts:86-87`) | Fix the table, or fix the function ([0006](./0006-typename-empty-sentinel.md)). |
| Constants | the index (`knowledge.md:75`) lists four — `EMPTY_STRING`, `SPACE_STRING`, `NUMBERS_STRING`, `ALPHABET_STRING` | the Constants body (`knowledge.md:392-399`) lists six — the same four plus `NULL_STRING` and `UNDEFINED_STRING`; the body and the implementation agree | Make the index list all six. |
| `isEmpty` | `knowledge.md:129-131` gives the `''`/`[]`/`{}` → true examples and stops there | the rule is the `!!input` fall-through behind those examples, so `isEmpty(null)`/`isEmpty(0)`/`isEmpty(false)` → `false` and `isEmpty(true)`/`isEmpty(new Date())` → `true` (`src/is/empty.ts:37-38`) | Incomplete rather than contradicted — rewrite the section around the real rule ([0008](./0008-isempty-semantics-and-null-safety.md)). |
| `dataClone` | "deep clones arrays, plain objects, and primitives… no shared references" (`knowledge.md:347`) | Date/Map/Set/WeakMap/RegExp/class/boxed/function/Symbol/BigInt are returned by reference at any depth, and cycles overflow (`src/data/clone.ts:64-82`) | State the pass-through set ([0009](./0009-dataclone-reference-sharing-and-cycles.md)). |
| `loopUntil` | `knowledge.md:362` describes it as looping until the condition is met | that is all the line says: the body runs **zero** times when the condition starts true, and the return is `void` (`src/loop/until.ts:58,67`) | Incomplete rather than contradicted — document zero-run and the void return ([0004](./0004-loop-result-contracts.md)). |
| `arrayCreate` | "number ⇒ fixed length filled with `undefined`" (`knowledge.md:213`) | no caveat for a non-integer, negative, `NaN` or `Infinity` size; `arrayCreate(Infinity)` still throws `RangeError: Invalid array length`, because `src/array/create.ts:71` never bounds the value | Add the non-integer/negative/`NaN`/`Infinity` rows. |
| `arrayWrapper` | `knowledge.md:228` lists the nine methods as a chainable facade | no caveats for `select`'s request types, the shared filter array, `random` ignoring the active filter, or `retain` never dropping a filter-hidden element | Fold in the fixes from [0005](./0005-array-wrapper-filter-sharing.md). |

## Public type contracts that never reach a consumer (P2)

| P | Item | Evidence | Suggested action |
|---|---|---|---|
| P2 | `ClassConstructor` and `ClassCreate` are declared without `export`, so the class helpers' generic contracts are invisible through the barrel (runtime is fine). | `src/class/constructor.ts:1`, `src/class/create.ts:4` | `export type` both. |
| P2 | Every loop helper keeps its `Argument` / `Callback` / `Condition` / `Structure` types private, so a consumer cannot annotate a saved callback and gets no help from the compiler on the payload shape. | `src/loop/for.ts:21,36,47,110`, `src/loop/until.ts:22,36,45`, `src/loop/while.ts:20,34,43` | Export the `Argument` types (they are the documented payload). |
| P2 | The `arrayWrapper` extension surface types (`ExtendList`, `ExtendFunction`, `WrapperFunction`, `Returned`, `Structure`) are still private, so a custom-callback wrapper cannot be fully typed by a consumer — the November 2026 pass exported `Params` only, so the fix is partial. | `src/array/wrapper/index.ts:29` (`Params`, now exported); `:54`, `:60`, `:66`, `:74`, `:109` (still private) | Export `ExtendList`/`ExtendFunction`/`Returned` at minimum. |
| P3 | `ObjectConstant` is type-only **and** not re-exported by the object barrel, so it is unreachable from the root. | `src/object/constant.ts:2`; asserted absent in `src/object/index.test.ts` | Export it from the object barrel and the root (see [0010](./0010-object-module-review-list.md) — `src/object/alias.ts:7` imports it, so deleting the file is not an option). |
| P3 | `objectExtract`'s `number` request case is still unimplemented and returns `undefined`; the JSDoc was rewritten in the November 2026 pass to state those always-`undefined` semantics, so the doc no longer lies, but the case remains a gap in the request contract. | `src/object/extract.ts:67` (documented semantics), `:80-84` (the unimplemented case); pinned by the "number → `undefined`" cases in `src/object/extract.test.ts` | Implement the case, or keep the documented `undefined` as the contract. |

## Barrel surface risks (P2)

| P | Item | Evidence | Suggested action |
|---|---|---|---|
| P2 | `array/wrapper/methods/is.ts` exports a **`isFunction`**, the same name `src/is/function.ts:23` exports. Today nothing collides only because `array/wrapper/index.ts` imports it privately; re-exporting `./methods` from that barrel would silently drop one at the root (`export *` ties are excluded, not merged). | `src/array/wrapper/methods/is.ts:39` vs `src/is/function.ts:23`; verified collision-free today by the root list in `src/index.test.ts` (97 names, hand-derived) | Rename the wrapper-local one (e.g. `isConditionFunction`) before anyone re-exports the methods folder. |
| P2 | `vitest.config.ts` excludes `src/**/index.ts` and `src/index.ts` from coverage, so the ≈120 barrel assertions in the suite contribute **0%** to the reported coverage figure — a future reader may conclude the barrels are untested. | `vitest.config.ts:40` (`coverage.exclude`), `src/index.test.ts` and the 18 module `index.test.ts` files | Keep the exclusion but note it in the package README/knowledge.md, or include barrels in coverage now that they are asserted. |
| P3 | Barrel tests import through two different mechanisms: legacy assertions use the self-name alias `@presource/core` (which resolves to `src/index.ts` via `package.json` `main`/`types`), while the full-surface assertions import the relative barrel — 105 test files take the alias, 18 take the relative path, so the same identity checks run against two different resolution paths. | mixed imports across `src/**/*.test.ts` | Normalize all package-internal test imports to relative paths in one sweep. |
| P3 | `arrayCreate(Infinity)` still exhausts the array length (`RangeError`), because the clamp added in this pass floors rather than bounds the value. | `src/array/create.ts:71-72`; deliberately not asserted (the throw is slow and memory-heavy) | Add a finite upper bound and a named error, then assert it. |

## Engine-sensitive assertions now in the suite (P3)

Recorded so a future Node/V8 upgrade does not read them as product regressions.
Each is a thrown-message or formatting assumption, not a value contract:

- `src/object/has.test.ts`, `src/object/each.test.ts`, `src/object/update.test.ts`,
  `src/object/alias.test.ts` — V8 messages (`Cannot convert undefined or null to
  object`, `… hasOwnProperty is not a function`, `Cannot add property b, object
  is not extensible`, `Cannot create proxy with a non-object as target or
  handler`).
- `src/to/string.test.ts`, `src/type/switch.test.ts` — `is not a function` and
  `Converting circular structure to JSON` substrings; two function-source
  assertions (`'() => {}'`, `'function() {}'`) depend on the transpiler's output
  formatting.
- `src/data/list.test.ts` — `Cannot convert a Symbol value to a string`.
- `src/object/proxy.test.ts` — one internal-symbol read
  (`Symbol(Symbol.toPrimitive)`, `Symbol(Symbol.toStringTag)`).
- `src/array/wrapper/methods/select.test.ts`, `src/function/queue.test.ts` —
  `toThrow(TypeError)` without a message; the file comments attribute it to the
  transform's output and to the destructuring failure respectively. The
  message-less `toThrow(TypeError)` pattern now spans roughly 45 sites across the
  suite, so a message-shape change touches all of them at once.
- `src/script/async.test.ts` — two cases register/restore an
  `unhandledRejection` listener so Vitest does not claim the escaped rejection,
  and several event-order assertions rest on V8 microtask/macrotask ordering.
- `src/data/clone.test.ts`, `src/json/*`, `src/is/*` — `Date`/`BigInt`/locale
  strings avoided deliberately (`new Date(0).toString()` compared against itself).
  One exception the list did not record: `src/json/stringify.test.ts:113-115`
  pins a BigInt message.

## `TODO: pending` inventory (21 markers plus one non-marker row, all pre-existing)

Every marker still in `src/**` after this pass, with where the behavior is
recorded here. The one non-marker row is marked as such and is included only for
cross-reference.

| Marker | File:line | Tracked in |
|---|---|---|
| BUG: `runTask(task)` fire-and-forget, retry errors lost | `src/script/async.ts:136` | [0001](./0001-script-async-never-settles.md) |
| Configs type is `{}` (unused) | `src/script/async.ts:19` | this file (P3) |
| return `memory` exposes mutable internals — the marker now says so itself and self-declares as traceability for a **decided** contract (the exposure is deliberate and the tests rely on it), not open work | `src/function/queue.ts:159-165` | [0002](./0002-function-queue-one-shot-busy.md) |
| Returns void while `loopWhile` returns `params.result` | `src/loop/until.ts:58` | [0004](./0004-loop-result-contracts.md) |
| `select` — null/undefined in `Possible` type, unhandled | `src/array/wrapper/methods/select.ts:13` | [0005](./0005-array-wrapper-filter-sharing.md) |
| `typeName` `''` handling — a plain comment, not a `TODO` marker, but it is the site that guesses `null` vs `undefined` | `src/type/switch.ts:85-87` | [0006](./0006-typename-empty-sentinel.md) |
| `booleanPartialFalse` recurses through `booleanPartialTrue` | `src/boolean/partial.ts:51` | this file — **caution**: applying the TODO as written flips `booleanPartialFalse({a:{b:true,c:true}})` from the correct `false` to `true`, because the object branch is evaluated by the `!boolValue` test in the caller. The nesting needs "all leaves truthy" reasoning, not a one-word swap. |
| `cache` param in signature, not in implementation | `src/data/clone.ts:39` | [0009](./0009-dataclone-reference-sharing-and-cycles.md) |
| `pending.callback()` called with no args on `.get` | `src/function/chain.ts:106` | this file (P3) |
| Hard-coded excluded properties | `src/function/control.ts:38` | this file (P3) |
| `fn.length` ignores rest parameters | `src/function/curry.ts:29` | this file (P3) |
| No cancel/abort API for `functionDelay` | `src/function/delay.ts:16` | this file (P3) |
| `throughGetQuery`/`currentKey` keep a **stale key** when a property read is not followed by a call (the marker also states each `functionProxy` call owns its own pair, so there is no cross-proxy sharing) | `src/function/proxy.ts:35-40` | this file (P3) |
| Async state slots are unimplemented — a real `TODO: pending` marker, with the async design block under it commented out (it also predates the current `{ key }` payload) | `src/function/state.ts:80-86` | this file (P2 — decide: implement or remove) |
| Missing type predicate `value is true` | `src/is/boolean.ts:25` | this file (P1) |
| Missing type predicate `value is false` | `src/is/boolean.ts:34` | this file (P1) |
| BUG: `jsonUpdate` mutates `primaryObject` | `src/json/update.ts:28` | [0010](./0010-object-module-review-list.md) |
| Number case unimplemented in `objectExtract` (the JSDoc at `:67` now states the always-`undefined` semantics) | `src/object/extract.ts:80-84` | this file (P3) |
| Stub: `resolveValue` never resolves, returns `{}` | `src/object/resolve.ts:23` | [0010](./0010-object-module-review-list.md) |
| BUG: `letter` mutated across words | `src/string/capitalize.ts:24` | this file (P1 — one-line fix: `const pos = letter < 0 ? letter + length : letter`, pinned cases in `src/string/capitalize.test.ts`) |
| Return type mismatch in `stringIncludes` | `src/string/includes.ts:55` | this file (P2) |
| BUG: `toString` returns `string[]` for two or more args, signature declares `string` | `src/to/string.ts:54` | this file (P1) |

Markers **removed** by this pass, because the code they describe was fixed:
`src/array/wrapper/methods/count.ts` (unrecognized keyword `TypeError`),
`src/array/wrapper/methods/random.ts` (debug `console.log`), and the
"always false" note in `src/array/wrapper/methods/is.ts` — all three were fixed in
the 2026-11 fix pass. A fourth marker this inventory used to carry, the unused
`request` parameter in `src/data/list.ts`, is gone together with the parameter
(November 2026 fix pass).

## Unrelated notes observed during the pass (P3)

- `string/capitalize.ts:24-25` also means the parameter is *rebased per word*, so
  `('ab cd ef', -2)` is `'Ab Cd Ef'` and `('hello world', -10)` is
  `'ello World'` — both pinned in `src/string/capitalize.test.ts`.
- `string/switch.ts:52-63` — the per-case closures ignore their argument and
  re-dispatch with the **case's own key** (`params.a('x')` runs case `a` with the
  original value), which the `Argument<T>` type at `:21-22` contradicts.
  `src/string/switch.test.ts` pins the observed `seen = ['a','b','b','b']`.
- `string/includes.ts:64` — the argument object is `{ value, ...params }`, so a
  case literally keyed `value` overwrites `args.value` (pinned).
- `class/create.ts:13-17` — a reference default declared in the shape is **not**
  cloned, so all instances share it; positional slots follow `Object.keys` order,
  so integer-like keys reorder ascending (both pinned).
- `array/each.ts:55-63` — the params object handed to every iteration is **one
  shared, mutated record** with five keys (`result` is not in the JSDoc list), so
  an array of collected params must be snapshotted inside the callback. Pinned by
  the exact `Object.keys` assertions in `src/array/each.test.ts`.
- `objectScan`'s `path` is copied per level (`scan.ts:55`) but the copy is handed
  to the callback before the child path is derived from it — see
  [0010](./0010-object-module-review-list.md).

## Out of scope for this list

- The nine numbered issues; this file deliberately excludes anything with its own
  proposal section.
- Test-framework choices (fake timers, `vi.spyOn`) and test style; the suite's
  determinism rules are recorded in the test files' own headers.
- Anything in `@presource/nexus` or the consumer packages, except where a core
  change would require auditing them (noted inline in 0006 and 0009).

## Update — 2026-11-28 (package split; wording not edited in place)

`@presource/nexus` was broken up: its pure engine (node/tree/flow/clipboard/editing/
bridge) moved to `@presource/workspace` (`packages/presource/workspace/`) and its React
UI to `@loadscript/workspace` (`packages/loadscript/workspace/`), which renders on top of
that engine. The **Out of scope** bullet above is left verbatim because this log's own
rule forbids editing an issue body to hide drift (see `README.md` → *Rules of the log*);
read it as: anything in `@presource/workspace`, `@loadscript/workspace` or the other
consumer packages. The same substitution applies to the `@presource/nexus` consumer-audit
named in [0006](./0006-typename-empty-sentinel.md) § Proposal — that proposal text is a
snapshot of the 2026-11-04 pass and is untouched.

## Update — 2026-12-05 (validity re-verification)

Re-verified against the working tree on 2026-12-05: **every row in this file still describes
live divergence** — no signature-drift row has been fixed, no `knowledge.md` line listed above
has been rewritten, and the unexported-type and barrel-surface rows all still read true. The
`TODO: pending` inventory still resolves in full: all 21 markers are present (several at drifted
coordinates — e.g. `script/async.ts` now `:20`/`:139`, `data/clone.ts` now `:59`,
`json/update.ts` now `:59`, `function/control.ts` now `:47`, `function/chain.ts` now `:108`,
`string/includes.ts` now `:75`, `object/extract.ts`'s marker now sits at `:80`), and the 22nd,
non-marker row survives as the explicit `resolveCaseName` helper described in the first
correction below. Corrections to record:

- **The "`typeSwitch` guesses the difference afterwards" clause in the `knowledge.md` drift
  table (and the matching inventory row citing `src/type/switch.ts:86-87`) is stale.**
  `resolveCaseName` now answers `undefined` and `null` explicitly before any name lookup
  (`src/type/switch.ts:110-111`); only a constructor-less `''` still maps onto `'null'`
  (`src/type/switch.ts:115`). The row's substance stands — `knowledge.md` still advertises
  `typeName(null)` → `'null'` while the function returns `''` (`src/type/name.ts:34`) — but
  nothing guesses any more.
- **`functionDelay`'s "replaces the stored handle" wording is imprecise.** Nothing is stored:
  the reschedule helper is a fresh recursive `functionDelay(callback, time)` call
  (`src/function/delay.ts:30`) inside the exported arrow (`:22-23`), and that new timer's handle
  is simply discarded. The consequence the row describes is unchanged — the initial handle is the
  only one that escapes, so a self-rescheduling callback cannot be stopped from outside — but the
  mechanism is a dropped handle, not an overwritten one.
- **Three counts in this file have drifted.** Alias-importing test files are now **107** (the
  barrel-surface row says 105); module `index.test.ts` files are now **19 plus the root
  `src/index.test.ts`** (the coverage row says 18) — the P3 row's other half, "18 take the
  relative path", is still exactly right; and the message-less `toThrow(TypeError)` sites are now
  **49** (the engine-sensitive bullet says roughly 45). The two exact counts are exact: the root
  export list is **97** names (`src/index.test.ts`) and the barrel test blocks total **120**.
- **The engine-sensitive bullet misattributes one message.** `'Cannot add property b, object is
  not extensible'` is not pinned in `src/object/has.test.ts` / `each.test.ts` / `update.test.ts` /
  `alias.test.ts` — those four pin the other four V8 messages listed there. The extensible message
  is pinned only in `src/object/fill.test.ts:141` (the frozen-target `objectFill` case), so add
  that file to the bullet's list.
- **Anchor arbitration against the sibling issues.** This file's `src/type/name.ts:34` (the `''`
  early return) and `src/data/clone.ts:64-82` (the branches that pass values through) are the
  **correct** coordinates today; [0006](./0006-typename-empty-sentinel.md)'s `type/name.ts:14`
  and [0009](./0009-dataclone-reference-sharing-and-cycles.md)'s `clone.ts:44-53` are stale —
  both files carry their own dated Update with the current anchors, and neither body was edited.
