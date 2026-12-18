/**
 * While-loop abstraction.
 *
 * Provides a function-driven while loop that executes a callback as long
 * as a supplied condition predicate returns `true`.  Returning a non-
 * `undefined` value from the callback is treated as a success signal,
 * immediately terminates the loop, AND becomes the loop's return value —
 * the same contract `loopFor` publishes (docs/issues/0004).
 */


/**
 * Argument object passed to both the condition predicate and the callback
 * on every iteration.
 *
 * @property condition - The predicate function that decides whether to continue.
 * @property callback - The function executed each iteration.
 * @property count - Zero-based iteration counter; increments only on passes that do NOT break.
 * @property result - The last callback return value: `undefined` on every continuing pass, and
 *   the breaking value on the terminating pass (stored BEFORE the break test, for.ts ordering,
 *   so the loop returns it). A callback still can never observe a defined `result`: a defined
 *   return ends the loop, so no following pass exists (docs/issues/0004).
 */
export type Argument = {
  condition: Condition;
  callback: Callback;
  count: number;
  result: any;
};

/**
 * Predicate that receives {@link Argument} and returns `true` while the
 * loop should keep running.
 *
 * @param args - The current iteration arguments.
 * @returns `true` to continue looping; `false` to stop.
 */
export type Condition = (args: Argument) => boolean;

/**
 * Function invoked each iteration.
 *
 * @param args - The current iteration arguments.
 * @returns The iteration result.  Returning a non-`undefined` value signals
 *          success and immediately breaks the loop.
 */
export type Callback = (args: Argument) => any;

/**
 * Execute *callback* repeatedly while *condition* returns `true`.
 *
 * The condition gates the very first pass, so a false condition runs the body ZERO
 * times. On a non-breaking pass `params.count` is incremented and `params.result` is
 * stored. A breaking pass (any non-`undefined` return, including falsy `0` / `''` /
 * `false`) stores its value FIRST and then exits, so the break value IS the return
 * value (docs/issues/0004 proposal item 1 — the old break-before-store ordering that
 * made every return `undefined` is gone).
 *
 * @param condition - Predicate that returns `true` to keep looping. Checked once per
 *                    pass plus one final failing check when the loop ends normally.
 * @param callback - Function to execute each iteration.
 * @returns The breaking return value; `undefined` when the condition runs out of
 *          iterations — the same contract `loopFor` publishes (docs/issues/0004).
 */
export const loopWhile = (condition: Condition, callback: Callback) => {
  const params: Argument = {
    condition,
    callback,
    count: 0,
    result: undefined,
  };

  while (condition(params)) {
    const result = callback(params);
    // Store BEFORE the break test (for.ts:99-100 ordering): the breaking value must
    // reach the caller, which is exactly what the old ordering dropped (0004).
    params.result = result;
    // Non-undefined return is a success signal; exit immediately with it stored above.
    if (result !== undefined) break;

    // Count advances only on continuing passes; a continuing pass always stored `undefined`.
    params.count++;
  }
  return params.result;
};
