# Issue log — `@presource/core`

Findings against `packages/presource/core`, from the full review pass of
2026-11-04: every runtime module in `src/` was read, its actual behavior was
probed at runtime (plain `node` against `dist/presource-core.mjs`), and the
test suite was rewritten around the probed values.

> **Artifact note (2026-11-12), read before repeating any probe:** the parenthetical
> above is the dated record of how that pass worked and is kept as written. It no
> longer describes this package: `packages/presource/core` now publishes TypeScript
> SOURCE (`main`, `module`, `types` and every `exports` condition → `src/index.ts`,
> `files: ["src"]`) and has no `build` script, so there is no `dist/` to probe and
> raw `node` is not a runner for repo code. Re-probing today means
> `yarn vite-node` against `src/index.ts` — AGENTS.md "Runtime / runner policy" (a)
> and (c).

Each issue was one file. Unlike the sibling log at
`packages/underload/harness/docs/issues/` (which records capability gaps),
**most entries here are correctness findings**: the implementation contradicted
its own JSDoc, its own type signature, or `knowledge.md`. Where the behavior
looked deliberate, **Why it is the way it is** said so and the proposal worked
inside the rule.

> **Deletion (2026-12-18):** every issue resolved, so every per-issue file
> (`0001`–`0011`) has been deleted; this README is the surviving record. Issue
> numbers are permanent identifiers — in-code citations (`docs/issues/00NN` in
> `src/**` comments and test names) and `knowledge.md` still refer to them, and
> the index below keeps each number meaningful. Resolved-contract documentation
> now lives in the source's own comments and in `knowledge.md`.

## Verification baseline

Recorded on 2026-11-04 from `packages/presource/core`:

| Command | Result |
|---|---|
| `yarn vitest run --coverage` | 108 files / 1338 tests, all passing (was 101 files / 428 tests before this pass) |
| `yarn tsc --noEmit` | 0 diagnostics |
| Coverage | Statements 100% (1176/1176), Branches 99.27% (413/416), Functions 100% (372/372), Lines 100% (1076/1076) |

The three uncovered branches were proven dead code and were recorded in issue
0011 until the 2026-11-28 trim removed that section — they have since been
deleted from the source, and every other branch of every runtime module is
exercised.

## Index (historical — files deleted 2026-12-18)

All eleven issues resolved 2026-12-18; the per-issue files are deleted and the
table below is the permanent index. Issue numbers stay citable.

| Issue | Area | Severity | Status | One line |
|---|---|---|---|---|
| 0001 | `script/async` | Blocking | Resolved 2026-12-18 | `scriptAsync().process()` never settles when a task rejects or when a stale retry short-circuits, and the rejection surfaces only as `unhandledRejection`. |
| 0002 | `function/queue` | Blocking | Resolved 2026-12-18 | `busy` is never cleared on the drain/kill paths, so a `functionQueue` instance processes exactly one batch; a `null` entry throws before its guard, and `kill()` is not silent. |
| 0003 | `script/chain` | Significant | Resolved 2026-12-18 | `scriptChain` returns the plain accessor while its type advertises an awaitable relay, so awaiting it is a no-op barrier that never drains the queue. |
| 0004 | `loop/*` | Significant | Resolved 2026-12-18 | `loopWhile` breaks before storing its result so it can never return a defined value; `loopUntil` returns `void`; `params.result` is unobservable in all three loops. |
| 0005 | `array/wrapper` | Significant | Resolved 2026-12-18 | `select` mutates the shared `config.filter` array (silently narrowing its parent) and accepts request types it cannot evaluate; `random` ignores the active filter entirely, and `retain` can never drop filter-hidden elements. |
| 0006 | `type`, `is`, `to`, `object` | Significant | Resolved 2026-12-18 | `typeName` returns `''` for `null`, `undefined`, null-prototype objects and anonymous-class instances alike, so `typeSwitch` routes the latter two into the `null` case; `knowledge.md` documents different values. |
| 0007 | `type/switch`, `type/switchAsync` | Minor | Resolved 2026-12-18 | Nested delegation helpers exist only for declared case keys (undeclared → `TypeError`, not `default`), and the nested spread overwrites `args.value`. |
| 0008 | `is/empty`, `is/function` | Significant | Resolved 2026-12-18 | `isEmpty` falls through to `!!input`, so `true`/Date/Map/Set/function/class/Promise report "empty" while `null`/`0`/`false` report "non-empty"; `isEmptyArray`/`isEmptyObject` throw on `null`; generators are not functions. |
| 0009 | `data/clone` | Significant | Resolved 2026-12-18 | `dataClone` returns Date/Map/Set/RegExp/class/boxed/function values by reference and overflows the stack on a cyclic object, contradicting `knowledge.md`'s "no shared references". |
| 0010 | `object/*`, `data/list` | Review list | Resolved 2026-12-18 | Null-prototype hazards, reference aliasing, sentinel collisions, write-swallowing traps, read-mutating observer, and the two unimplemented stubs — one row each, for triage. |
| 0011 | cross-cutting | Review list | Resolved 2026-12-18 | Signature-vs-behavior drift, unexported public types, barrel surface risks, and every stale line in `knowledge.md`. |

## Severity vocabulary

- **Blocking** — a plausible consumer path crashes or never settles.
- **Significant** — silently wrong result, or the observable contract
  contradicts the JSDoc / type signature / `knowledge.md`.
- **Minor** — ergonomics, naming, or drift risk with a cheap fix.
- **Review list** — no single fix; rows for the owner to triage.
- **Closed** — already applied in this pass; kept for the evidence trail.

## Rules of the log (as the per-issue files stood; the log now lives here)

- Every claim carried a `path:line` reference. A claim that was **not**
  re-verified by reading the source was marked `unconfirmed`.
- Behavior described in an issue was **pinned by tests**, so a fix was a
  deliberate, visible change: the named test file was listed under **Tests to
  add** together with the expectations that must be updated.
- An issue was never edited to hide a regression — corrections went in a dated
  `## Update` section. With the files deleted, corrections and closures are
  recorded in the dated `## Update` sections of this README, and the index
  carries the status.

## Related

- `knowledge.md` (package root) — the API reference this log repeatedly cites.
- `packages/presource/workspace` (`@presource/workspace`) — the pure workspace engine
  split out of the retired `@presource/nexus`; depends on this package, and
  `packages/loadscript/workspace` (`@loadscript/workspace`) renders its React UI on top
  of that engine. `src/index.ts:19-23` records the move.

## Update — 2026-12-18 (resolution pass)

- **Baseline runner corrected in place** (the one in-place edit this pass makes): the table's first
  row now reads `yarn vitest run --coverage`. The recorded RESULT column is untouched — it
  describes the 2026-11-04 pass, not today. The `npx tsc --noEmit` row was left as written: same
  runner-policy smell, but this Update only discharges the one correction that was dispatched.
- **All eleven issues are resolved** in the working tree of 2026-12-18 (fixes landed uncommitted —
  each file's header status is flipped and carries a dated `## Update (2026-12-18)` with the key
  deltas; issue bodies were not rewritten, per *Rules of the log*):
  0001 scriptAsync settles (bounded retry, no lost errors) · 0002 queue reusable (`memory.busy`,
  silent kill, nullish-safe items) · 0003 chain accessor truly awaitable · 0004 loops return the
  break value (payload types exported) · 0005 wrapper select/random/retain/each/w-e-c-i/callable
  all settled · 0006 option B — `''` sentinel kept, routing by value, docs fixed · 0007 canonical
  helpers + `parentValue` in both switches · 0008 isEmpty contract flipped (+ one recorded
  deviation: `isEmpty(0)` stays `false`) · 0009 dataClone option B — cycles, per-type branches,
  symbol keys · 0010 all 19 rows fixed or documented · 0011 signature drift closed, three P3 rows
  deliberately remain (wrapper `isFunction` rename, import normalization, and — discharged here —
  the coverage-exclusion note, now in `knowledge.md`).
- The index table's "closing moves it to the bottom with the closing commit" rule is deliberately
  NOT applied yet: the fixes are uncommitted working-tree state, so there is no closing commit to
  cite. Reorder the rows when the fix pass is committed.
- Suite state after the fixes: 100% coverage thresholds (lines/statements/functions/branches) are
  enforced by `vitest.config.ts`; the 2026-11-04 numbers above are historical.

## Update — 2026-12-18 (resolved-issue files deleted)

- All eleven issue files (`0001`–`0011`) are deleted: every issue is resolved (fixes in the
  working tree, uncommitted as of this write). This README + the index above are the record;
  the superseded "reorder rows on commit" note above is discharged by the deletion.
- **Surviving leftovers, preserved from the deleted 0011** (both P3, deliberately deferred):
  - The wrapper-local `isFunction` name collision is UNCHANGED —
    `src/array/wrapper/methods/is.ts` still exports `isFunction`; it stays collision-free only
    because the methods barrel is not re-exported at the root. The rename (e.g. `isConditionFunction`)
    is deferred until someone needs that re-export.
  - The two-mechanism test imports were NOT normalized: 108 test files take the `@presource/core`
    alias, 18 the relative barrel. Cosmetic; left as-is.
  (The third 0011 P3 row — noting the coverage exclusion — was discharged into `knowledge.md`'s
  Coverage note before deletion.)
- **Deviation preserved from the deleted 0008:** the acceptance list said `isEmpty(0)` → `true`,
  but the implementation keeps `isEmpty(0)` → `false` (the `number: () => isNaN(input)` branch
  stands); the falsy-empty set is `false`/`0n`/nullish/`NaN`, not every falsy value. The
  trade-off is stated in `src/is/empty.ts`'s comments.
- Resolved-contract documentation now lives in the source's own comments (`docs/issues/00NN`
  citations in `src/**` remain valid as pointers to these issue numbers) and in `knowledge.md`.
