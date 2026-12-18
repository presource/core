/**
 * Delay utilities — wraps `setTimeout` to schedule a callback with an optional
 * delay, and provides a `delay` helper on the argument object so the callback
 * can re-schedule itself.
 */

/**
 * Schedules `callback` to run after `delay` milliseconds. The callback receives
 * an object with a `delay(time)` method to re-schedule itself for a later time;
 * that helper RETURNS the fresh timer's handle, so a self-rescheduling callback
 * can capture it and `clearTimeout` the rescheduled run (docs/issues/0011 P3 —
 * the handle used to be dropped, leaving no way to stop the chain from outside).
 *
 * @param callback - The function to invoke after the delay. It receives a single
 *                   argument `{ delay: (time: number) => handle }` for rescheduling.
 * @param delay - Milliseconds to wait before invoking the callback. Defaults to 0
 *                (next macrotask tick).
 * @returns The `setTimeout` handle of the initial timer.
 */
export const functionDelay = (callback: (...args: any[]) => void, delay: number = 0) =>
    setTimeout(() => {
        // Invoke the callback with the single `{ delay }` argument object; its return
        // value is dropped (`setTimeout` swallows the arrow's result anyway).
        callback({
            // Reschedule helper — the callback can call this to run itself again later.
            // The brand new, independent timer's handle is RETURNED to the callback so a
            // captured rescheduled run stays cancellable (docs/issues/0011 P3).
            delay: (time: number) => functionDelay(callback, time)
        });
    }, delay);
