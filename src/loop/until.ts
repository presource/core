/**
 * Until-loop abstraction.
 *
 * Executes a callback repeatedly until a supplied condition predicate
 * returns `true`.  This is the logical inverse of {@link loopWhile}.
 * Returning a non-`undefined` value from the callback terminates the
 * loop early AND becomes the loop's return value (docs/issues/0004).
 */




/**
 * Argument object passed to both the condition predicate and the callback
 * on every iteration.
 *
 * @property condition - The predicate function that returns `true` to stop.
 * @property callback - The function executed each iteration.
 * @property result - The last callback return value: `undefined` on every continuing pass, and
 *   the breaking value on the terminating pass (stored BEFORE the break test, for.ts ordering,
 *   so the loop returns it). A callback still can never observe a defined `result`: a defined
 *   return ends the loop, so no following pass exists (docs/issues/0004).
 * @property count - Zero-based iteration counter; increments only on passes that do NOT break.
 */
export type Argument = {
  condition: Condition;
  callback: Callback;
  result: any;
  count: number;
};

/**
 * Predicate that receives {@link Argument} and returns `true` when the
 * loop should stop.
 *
 * @param args - The current iteration arguments.
 * @returns `true` to stop looping; `false` to continue.
 */
export type Condition = (args: Argument) => boolean;

/**
 * Function invoked each iteration.
 *
 * @param args - The current iteration arguments.
 * @returns The iteration result.  Returning a non-`undefined` value
 *          signals success and immediately breaks the loop.
 */
export type Callback = (args: Argument) => any;

/**
 * Execute *callback* repeatedly until *condition* returns `true`.
 *
 * The condition is evaluated in the `while (!condition(params))` header BELOW, so this
 * is a pre-checked loop: `loopUntil(() => true, cb)` runs the callback ZERO times.
 * It is `while (!condition)`, not `do … while (!condition)`. A non-`undefined` callback
 * return breaks the loop early (falsy values like `0`, `''` and `false` all break).
 *
 * @param condition - Predicate that returns `true` to stop looping. Checked before every
 *                    pass, including the first; a body break skips the next check.
 * @param callback - Function to execute each iteration.
 * @returns The breaking return value; `undefined` when the condition stops the loop — the
 *          same shape `loopWhile` returns (docs/issues/0004 proposal item 2 resolved the
 *          old void return; the three helpers now agree on one contract).
 */
export const loopUntil = (condition: Condition, callback: Callback) => {
  const params: Argument = {
    condition,
    callback,
    result: undefined,
    count: 0,
  };
  // Note: `!condition` makes this the logical inverse of loopWhile — and, like
  // `loopWhile`, the condition is checked BEFORE the first pass (zero-run when true).
  while (!condition(params)) {
    const result = callback(params);
    // Store BEFORE the break test (for.ts ordering), then hand it back — the old
    // dropped-value / void-return ordering is resolved (docs/issues/0004).
    params.result = result;
    // Non-undefined return is a success signal; exit immediately with it stored above.
    if (result !== undefined) break;

    // Count advances only on continuing passes; a continuing pass always stored `undefined`.
    params.count++;
  }
  return params.result;
};
