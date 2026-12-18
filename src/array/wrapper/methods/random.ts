/**
 * Wrapper `random` method implementation.
 *
 * Returns a randomly selected element from the wrapped array.
 */

import { Params } from '..';

/**
 * Signature for the random method handler.
 */
type RandomFunction = (params: Params) => any;

/**
 * Returns a single randomly chosen element from the FILTERED view.
 *
 * Draws through `instance.get()` so an active `select` filter narrows the draw —
 * the single filter policy every sibling read (count/keys/get) already uses
 * (0005 item 3; the old raw-`element` read ignored the filter). Exactly one
 * `Math.random()` draw per call, uniform across the filtered population.
 * An empty (or fully filtered-out) population yields `undefined` because
 * `elements[0]` is absent — callers must null-check the result.
 *
 * @param params - The wrapper parameter object.
 * @returns A random element from the filtered view of the underlying array.
 */
export const randomFunction: RandomFunction = (params) => {
    // Filtered view: one pass through keys/each, so select() predicates apply
    const elements = params.instance.get();
    const index = Math.floor(Math.random() * elements.length);

    return elements[index];
};
