# 0003 - `scriptChain` returns the plain accessor, not the awaitable relay its type advertises

> **Status:** Open
> **Severity:** Significant
> **Area:** `src/script/chain.ts` (sequential callback relay)
> **Date opened:** 2026-11-04

> 2026-11-28 — trimmed: claims resolved by the November 2026 passes were removed at the owner's direction; pre-trim text is in git history.

## Context

`scriptChain({ a, b })` builds a dispatcher: each key of the input object
becomes a trigger method, invoking a trigger enqueues that callback into a
`functionQueue`, and the value a **trigger call** returns is a "relay" — a
promise that settles when that run drains. The declared return type still
describes the dispatcher itself as that relay:

- `:37` — `type RelayObject<T> = Promise<any> & { [key in keyof T]: CallbackTrigger<T> }`;
- `:59` — the `ScriptChain` signature returns `RelayObject<T>`.

The value actually returned is not thenable. `chain.ts:6` and `:35` name this
file as the tracker for that mismatch, so this file stays its tracker. The
header and the JSDoc were rewritten in the November 2026 pass and now describe
the accessor honestly (`:1-17`, `:54-58`, `:72-73`), so the open half of this
issue is the **type**, not the prose.

## Gap

A consumer that writes what the declared type invites gets a silent no-op
barrier:

```ts
const chain = scriptChain({ step: ({ script }) => { /* async work */ script.next(); } });
await chain;            // resolves immediately — `chain` is a plain function
chain.step();           // this is the call that actually enqueues
await chain.step();     // this one does return the real relay
```

- `scriptChain` returns `script` (`:151-152`), a plain function that
  `objectUpdate` gave the trigger methods to. `await script` therefore resolves
  to the function itself on the next microtask — the runtime value has no
  `then`, and the queue is never even created, because `generateInstance()` runs
  only inside a trigger invocation (`:89`).
- The real relay is created lazily (`:104-149`) as a `promiseCreate` promise
  decorated with the same methods (`:109`), and it is returned *only* from a
  trigger call (`:99`). So the only awaitable handle is the return value of
  `chain.someStep()`.
- That handle is also transient per run: the `complete` listener nulls `relay`
  and `queue` (`:137-138`), so the next trigger builds a fresh pair (including a
  fresh `functionQueue` at `:117`). Two interleaved chains therefore await
  **different** promises, and an await of the first relay resolves as soon as
  the *first* run drains.
- Calling the returned value directly — `script()` — returns `null` (`:78-80`),
  which is a third distinct behavior for the same object and is now pinned by a
  test.

The net effect: `await scriptChain(...)` looks like a drain barrier and is not
one, which is exactly the failure mode a sequential script runner should not
have.

## Why it is the way it is

Laziness is intentional and stated: `:15-16` — "The relay instance is created
lazily on the first invocation and cleared once the queue drains". The reason is
visible in `:104-149`: the relay promise can only be settled by the queue's
`complete` listener (`:135-147`), so the queue and the promise must be created
together, and creating them eagerly would fire `complete` on an empty queue.
Returning a function also keeps the "methods are reachable before anything runs"
property, which is why `:151` copies the callbacks onto `script`.

What is missing is the last step of the typed contract: the accessor's own
thenable behavior. A `then` forwarding to `generateInstance()` + the current
relay would make `RelayObject<T>` (`:37`) true at runtime without changing the
lazy creation rule.

## Evidence

- `src/script/chain.ts:78-80` — `const script: any = () => { return null; };`.
- `src/script/chain.ts:83-84` — `relay` and `queue` start `null`.
- `src/script/chain.ts:87-101` — wrapped callbacks: `generateInstance()` (`:89`)
  then `queue(async () => …)` (`:94-97`) then `return relay` (`:99`).
- `src/script/chain.ts:104-149` — lazy creation: `relay = promiseCreate(promiseControl)`
  (`:108`), `objectUpdate(relay, callbacks)` (`:109`), `queue = functionQueue({…})`
  (`:117`), and the `complete` listener that settles the relay and nulls both
  (`:135-147`).
- `src/script/chain.ts:151-152` — `objectUpdate(script, callbacks); return script;`
  — the returned value is the accessor, not `relay`.
- `src/script/chain.ts:37,59` — `RelayObject<T> = Promise<any> & {…}` and the
  `ScriptChain` return type: the two places that type the returned value as an
  awaitable relay.
- `src/script/chain.ts:6,35` — the source comments that point at this file as the
  tracker for the mismatch.
- Settled context, not an open claim: a throwing step is **not** swallowed — the
  per-run failure box and the relay rejection are at `src/script/chain.ts:111-147`,
  pinned in `src/script/chain.test.ts:279-371`.
- Pinning tests: `src/script/chain.test.ts` — "calling the relay directly before
  first use returns `null`", and the case asserting `await relay` resolves to the
  accessor itself (`expect(await relay).toBe(relay)`), which is the written-down
  form of this gap.

## Proposal

Smallest change that makes the runtime match the declared type:

1. Keep the lazy creation and the returned function, and make the returned
   function thenable: give `script` a `then(onFulfilled, onRejected)` that calls
   `generateInstance()` and forwards to the *current* relay. That makes
   `await scriptChain(...)` and `await chain.step()` behave identically, with no
   change to enqueue semantics or to the `null` returned by `script()` (a
   `then` property does not affect direct calls).
2. Track the relay in a stable holder so awaiting an already-drained chain
   resolves instead of hanging: create the relay on demand but resolve
   immediately when the queue is empty and nothing was ever enqueued.

The documentation-only alternative once proposed here (say the relay is returned
**from a method call** and that the top-level value is only a dispatcher) was
applied in the November 2026 pass — `:1-17`, `:54-58`, `:72-73` now read that way
— but it did not fix the misleading `await`, so items 1 and 2 stay open.

Alternatives considered and rejected:

- **Return the eager relay (`promiseCreate`) and put the methods on it.** Matches
  the type most literally, but the empty-queue `complete` fires on the deferred
  processor, so an eagerly created relay resolves before any step has run. It
  also breaks the "call the accessor directly returns `null`" behavior the tests
  pin.
- **Return a class instance with explicit `run()`/`step()` methods.** Cleanest
  long-term, but it is a public API break for every consumer of `scriptChain`.

## Acceptance criteria

- `await scriptChain(list)` does not resolve before the enqueued callbacks have
  run, or the declared return type at `:37`/`:59` no longer advertises a promise.
- `chain.step()` still returns an awaitable that settles when that run drains
  (resolve `undefined`, or reject with the run's first error — `:145-146`).
- Interleaved runs are either documented or fixed: an await of a relay captured
  from run N must not resolve on behalf of run N+1.
- The `script()` → `null` behavior is preserved or explicitly removed from the
  tests with a note.

## Tests to add

`src/script/chain.test.ts`:

- replace `expect(await relay).toBe(relay)` with an assertion that awaiting the
  top-level value waits for the enqueued callbacks (the spy on the step callback
  must show it ran **before** the await resolved);
- new: two sequential chains from one `scriptChain` result, asserting both
  callbacks ran and each await resolved after its own run (each run builds its
  own `functionQueue` at `:117`, so this case is reachable today);
- new: `await chain.step()` ordering — the second enqueued step must run after
  the first, which is the whole point of the relay;
- keep the `{ script, args }` payload assertions (they are the useful part of the
  current file).

## Out of scope

- Replacing `functionQueue` as the engine.
- Making the relay cancellable.
