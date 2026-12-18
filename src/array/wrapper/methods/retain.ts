/**
 * Wrapper `retain` method implementation.
 *
 * Keeps only the elements that satisfy the given callback predicate,
 * removing all others. The inverse of `remove`.
 */

import { Params } from '..';

/** Argument passed to the retain callback. */
type Arguments = any;

/**
 * Predicate callback that returns true to keep an element, false to discard it.
 */
type Callback = (args: Arguments) => boolean;

/**
 * Signature for the retain method handler.
 */
type RetainFunction = (params: Params, callback: Callback) => any;

/**
 * Retains only the elements for which the callback returns true.
 *
 * Filter policy (0005 item 3): the predicate decides WITHIN the filtered view —
 * indexes it accepts (visited through `each`) survive, and the complement is
 * removed from the RAW array, so filter-hidden elements are dropped too. That
 * makes the accepted set the single definition of "retained": with no filter it
 * reduces to the classic inverse-of-remove, and `select(x).retain(() => false)`
 * empties the array instead of keeping the hidden elements.
 *
 * The removal runs through a filter-less root wrapper over the same array:
 * `instance.remove` resolves its keys through the ACTIVE filter, which would
 * silently skip exactly the hidden indexes this policy must drop.
 *
 * @param params - The wrapper parameter object.
 * @param callback - Predicate function; return true to keep, false to remove.
 * @returns The wrapper instance for chaining.
 */
export const retainFunction: RetainFunction = (params, callback) => {
    const { instance, element, wrapper } = params;

    // Survivors: indexes the predicate accepts within the filtered view.
    // Block-bodied callback — a push-style return would short-circuit `each`.
    const kept = new Set<number>();
    instance.each((data: any) => {
        if (callback(data)) kept.add(data.index);
    });

    // The complement over the raw array: everything not accepted above, hidden
    // elements included, in ascending order (remove's compaction contract).
    const toRemove: number[] = [];
    for (let index = 0; index < element.length; index++) {
        if (!kept.has(index)) toRemove.push(index);
    }

    // Root wrapper = no active filter, so every listed index is reachable.
    // An empty list leaves the array untouched (remove's early exit).
    wrapper(element).remove(toRemove);

    return instance;
};
