# 0009 - `dataClone` shares Date/Map/Set/RegExp/class instances by reference and overflows the stack on cycles

> **Status:** Open
> **Severity:** Significant
> **Area:** `src/data/clone.ts`
> **Date opened:** 2026-11-04

> 2026-11-28 — trimmed: claims resolved by the November 2026 passes were removed at the owner's direction; pre-trim text is in git history.

## Context

`dataClone` is the documented replacement for `JSON.parse(JSON.stringify(x))` in
this workspace ("When To Use What" in the agent guidance, and `knowledge.md`:
"deep clones arrays, plain objects, and primitives recursively… no shared
references"). That guide line still overstates it; the module header was reworded
on 2026-11-19 and now names the by-reference set (`src/data/clone.ts:3-8`, with
the matching dispatch notes in the JSDoc at `:41-50`). The example at `:32-37`
shows a nested object mutation not affecting the original.

It is independent for arrays and plain objects. For everything else it is the
identity function, and for cycles it does not return at all.

## Gap

**Built-in and class values are returned by reference, at any depth.**
`clone.ts:42-56` dispatches on `typeName` and only implements `array` (`:44`) and
`object` (`:46-53`); `default` (`:55`) returns the value unchanged, and the
comment there ("Primitives and other types are immutable") is the crux of the
bug — a `Map` is not immutable. Measured, nested inside an object:

```ts
const src = { when: new Date(0), tags: new Set(['a']), meta: new Map() };
const copy = dataClone(src);
copy.when === src.when;   // true  — same Date
copy.tags === src.tags;   // true  — mutation leaks into src
copy.meta.set('k', 1);    // src.meta now has 'k'
```

The same applies to `WeakMap`, `RegExp`, boxed primitives, functions, Symbols,
BigInts, and every class instance (verified with `toBe`, including
`instanceof`-preserving identity). A consumer who clones a state object to
snapshot it gets a snapshot that shares every mutable non-plain member — the
exact failure the utility exists to prevent. The plain-object/array branches are
correct, so the surprise only appears for the types the doc does not name.

**A cyclic plain object does not throw a useful error — it dies.**
`:44`/`:50` recurse with no visited set, so `const o = {}; o.self = o`
recurses until the stack overflows. Observable as `RangeError`, which the test
suite now pins, but it is a crash rather than a clone, and nothing in the JSDoc
warns about it.

**The declared cache parameter is unused.** `:19` declares
`dataClone<T>(data, cache?: any[])` and `:16` documents it as "tracking
already-seen references (reserved for future circular-reference support)", while
`:40` does not accept a second parameter and `:39` carries
`TODO: pending - cache param in type signature but not in implementation`. So the
type advertises the one capability the implementation lacks.

**Two quieter losses.** `:47` always builds a bare `{}` and copies with
`objectEach`, which iterates own enumerable **string** keys — so symbol keys and
non-enumerable properties are dropped silently — and a value whose `typeName` is
`''` (a null-prototype object, see
[0006](./0006-typename-empty-sentinel.md)) lands on `default` and is shared by
reference like the built-ins.

## Why it is the way it is

The `default` branch is a deliberate performance choice: cloning `Date`/`Map`
correctly requires per-type handling, and the author chose to treat
"not array, not plain object" as "leaf". Under that rule the implementation is
internally consistent; what is wrong is the `knowledge.md` line that generalizes
it into "no shared references" (the module header was reworded on 2026-11-19 to
name the pass-through set — see Context).

Cycles are the one case the rule cannot rescue, and `:16`/`:39` show the author
already identified the missing visited-set as the fix, with the parameter
designed but never wired.

## Evidence

- `knowledge.md:347` — "Deep clone of arrays, objects, and primitives. No shared
  references." — the only unconditional claim left; the module header at
  `src/data/clone.ts:3-8` and the JSDoc dispatch notes at `:41-50` were reworded
  on 2026-11-19 and already name the by-reference set.
- `src/data/clone.ts:16,19` — the documented-but-unused `cache` parameter.
- `src/data/clone.ts:39` — `TODO: pending - cache param in type signature but not
  in implementation`.
- `src/data/clone.ts:40` — `(data) =>`, one parameter.
- `src/data/clone.ts:44-53` — the only two cloning branches (array via `map`,
  plain object via `objectEach` into a fresh `{}`); `:55` `default: ({ value })
  => value`.
- `src/object/each.ts` — `Object.keys`-based iteration, hence the symbol /
  non-enumerable drop from `:48-51`.
- Runtime confirmation from this pass (probed against `dist`, asserted in tests):
  `dataClone({d:new Date(0)}).d === original.d`, same for `Map`/`Set`/`WeakMap`/
  `RegExp`/class instance/boxed primitive/function/Symbol/BigInt/
  `Object.create(null)` and for those values nested inside objects and arrays;
  mutating the cloned `Map` changes the source `Map`; `const o = {a:1}; o.self = o`
  → `toThrow(RangeError)`; a sparse array's holes are preserved; symbol keys are
  absent from the result; integer-like keys come back in ascending order.
- Pinning tests: `src/data/clone.test.ts` — 25 cases; the identity assertions are
  `toBe`-based and each carries a comment naming the type that is shared.

## Proposal

1. **Wire the cache.** Change `:40` to `(data, cache = new WeakMap())`, check
   `cache.has(data)` before recursing in both branches, store the fresh
   container before descending, and return the cached copy for a repeat visit.
   That single change fixes the cycle crash (a cyclic object clones into a cyclic
   copy) and removes the TODO at `:39`. Keep the `Structure` type but express
   `cache` as `WeakMap<object, any>` so it matches the implementation, and make it
   optional and undocumented-for-public-use if the signature must stay stable.
2. **Decide the built-in story, then make doc and code agree.**
   - *Option A (preferred):* keep `default` as pass-through and state it
     precisely in `knowledge.md` — "arrays and plain objects are deep-copied;
     every other value, including `Date`, `Map`, `Set`, `RegExp`, functions and
     class instances, is carried over by reference". The module header and the
     JSDoc have said exactly this since the 2026-11-19 reword, so only the guide
     is left. Cheap, honest, zero behavior risk for the nine consumer packages.
   - *Option B:* add per-type branches for `Date` (`new Date(+v)`), `RegExp`
     (`new RegExp(v.source, v.flags)`), `Map`/`Set` (rebuild, cloning entries),
     and clone class instances via `Object.create(Object.getPrototypeOf(v))` plus
     own-key copy, all routed through the same cache. More useful, but it changes
     results for consumers that *rely* on identity (a state store holding a Map
     handle, a cloned config holding a Date used as a cache key), so it needs a
     workspace-wide audit.
3. Either way, copy symbol keys too (`Reflect.ownKeys` filtered to enumerable) in
   `:48`, or document the string-keys-only rule at `:24-26`.

Alternatives considered and rejected:

- **Delegate to `structuredClone`.** Handles cycles and built-ins natively, but it
  throws on functions and class instances and drops prototypes/methods, which is
  a bigger behavior change than option B — and it is unavailable in some
  jsdom-adjacent runtimes this package targets.
- **Throw explicitly on the first cycle instead of cloning one.** Simpler than a
  WeakMap, but `dataClone` is used on live state trees where a back-reference is
  normal, and "your snapshot crashed" is not a useful answer.

## Acceptance criteria

- A cyclic plain object/array clones successfully, and the clone's cycle points
  at the clone (`copy.self === copy`).
- `knowledge.md` states exactly which types are copied and which are carried
  over — no unconditional "no shared references" claim there (the module header
  and the JSDoc already state it).
- If option B is taken: `Date`/`Map`/`Set`/`RegExp` results are `not.toBe`
  the source and `toBeInstanceOf` the right constructor; class instances keep
  their prototype.
- Symbol/non-enumerable handling matches the documentation.

## Tests to add

`src/data/clone.test.ts`:

- new: `const o: any = { a: 1 }; o.self = o` → clone succeeds, `copy.self === copy`,
  and `copy.a === 1`;
- new: a cyclic array (`arr.push(arr)`) with the same assertions;
- new: mutual cycles across two objects (`a.b = b; b.a = a`);
- new: the same `Date` appearing twice in one tree — with the cache it must
  collapse to a single cloned instance (`copy.x === copy.y` under option B);
- replace the `toThrow(RangeError)` cycle case with the successful-clone
  assertions;
- the built-in identity assertions stay under option A and flip to
  `not.toBe` + `toBeInstanceOf` under option B.

## Out of scope

- Prototype-preserving cloning in general (option B only).
- Detaching functions or Symbols (they are genuinely by-reference in every
  reasonable implementation).
- Performance benchmarks or an iterative (stack-free) rewrite.
- `dataList`'s separate symbol-key and delete-trap problems
  ([0010](./0010-object-module-review-list.md)).

## Update — 2026-12-05 (validity re-verification)

Re-verified against the working tree on 2026-12-05: **the issue still stands** — all four
claims hold. Built-ins, class instances, boxed primitives, functions, Symbols, BigInts and
null-prototype objects are still returned by reference at any depth; a cyclic plain object or
array still dies with `RangeError` rather than cloning; the declared-but-unused `cache`
parameter is still only in the type; symbol keys and non-enumerable own properties are still
dropped.

Corrections to the body's narrative and anchors — recorded here rather than edited in place,
per `README.md` → *Rules of the log*:

- **`src/data/clone.ts` was rewritten for performance, so the `typeName`/`typeSwitch`/`objectEach`
  dispatch shape that Gap, Why and Evidence describe no longer exists** (the `:42-56` dispatcher,
  the `:44`/`:46-53` branches, the `:55` `default: ({ value }) => value` and the `:47`/`:48-51`
  `objectEach` copy are all dead coordinates). The current shape is direct predicates with no
  dispatch at all: uncached recursion for arrays at `src/data/clone.ts:65` (`data.map(…)`) and for
  plain objects at `:74`, the `Object.keys` loop rebuilding into a bare `{}` at `:71-75`, and the
  unconditional fall-through `return data` at `:82` — which is the same by-reference leak, now one
  statement instead of a `typeSwitch` case. The rewritten header documents the pass-through set
  and the sparse-array/getter consequences (`:27-46`). The `cache?: any[]` declaration is still in
  the `Structure` type (`src/data/clone.ts:18`) while the implementation takes one parameter
  (`:60`), and the verbatim TODO is now at `src/data/clone.ts:59`.
- **Behavior is unchanged and still pinned**, so the rewrite is not a partial fix: shared
  references for Date/Map/Set/RegExp/class/boxed/function values in `src/data/clone.test.ts:88-155`;
  the cyclic `RangeError` for both an object and an array at `:299-315`; symbol keys dropped at
  `:219-227`; non-enumerable own props dropped and enumerable getters invoked once at
  `:253-296`.
- **`knowledge.md:347` still reads "Deep clone of arrays, objects, and primitives. No shared
  references."** — so Option A is still only half shipped: the module header and JSDoc have named
  the pass-through set since the 2026-11-19 reword, and the guide line this issue exists to
  correct is the one line left.
