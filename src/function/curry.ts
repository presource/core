/**
 * Curry utilities — converts a multi-argument function into a curried function
 * that can be called with fewer arguments, returning a new function for the
 * remaining parameters until all are provided.
 */

/**
 * Recursive type that transforms a function signature into its curried form.
 * Each curried step accepts either the first remaining argument (returning the
 * next curried step) or all remaining arguments at once (returning the final result).
 */
type Curried<F> = F extends (first: infer A, ...rest: infer Rest) => infer R
	? Rest extends []
		? F
		: ((arg: A) => Curried<(...args: Rest) => R>) | ((...args: [A, ...Rest]) => R)
	: F;

/**
 * Converts `fn` into a curried function. Each invocation accumulates arguments.
 * When the number of provided arguments REACHES `fn.length` (the original parameter
 * count), the original function is executed with every provided argument; otherwise a
 * new partially-applied function is returned.
 *
 * The gate is `>=`, not `===` (docs/issues/0011 P3): over-applied calls fire with all
 * arguments passed through, and targets whose `fn.length` is smaller than the declared
 * parameter list (rest / defaulted parameters) are curriable instead of stuck
 * re-binding forever.
 *
 * @param fn - The function to curry.
 * @returns A curried version of `fn` that accepts arguments one or more at a time.
 */
export const functionCurry = <F extends (...args: any[]) => any>(fn: F): Curried<F> => {
    const curried = (...args: any[]): any => {
        // Enough arguments provided (full arity OR over-application) — fire through with
        // every argument; `fn.length` ignores rest/defaulted parameters, so the `>=`
        // comparison is what keeps those targets callable at all (docs/issues/0011 P3).
        if (args.length >= fn.length) {
            return fn(...args);
        }
        // Not all arguments provided yet, return a new partially-applied function
        return curried.bind(null, ...args);
    };
    return curried as Curried<F>;
};
