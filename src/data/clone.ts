/**
 * Deep cloning utilities.
 *
 * Recursively clones arrays, plain objects, the built-in container forms (Date, RegExp,
 * Map, Set) and boxed primitives (String/Number/Boolean/Symbol/BigInt), plus class
 * instances and prototype-less objects — each rebuilt on its own prototype. Functions,
 * symbols, bigints and WeakMaps are genuine by-reference leaves and stay shared. Cyclic
 * structures clone successfully: every fresh container is registered in the per-call WeakMap
 * cache before it is descended into, and a repeated visit returns the cached copy, so shared
 * sub-trees collapse to single cloned instances in the result.
 */

/**
 * Signature for a generic deep-cloning function.
 *
 * @typeParam T - The type of the value being cloned.
 * @param data - The value to clone.
 * @param cache - Optional per-call cache of already-cloned containers keyed by their source
 *                object (a WeakMap, so clones never retain the source). Defaults to a fresh
 *                WeakMap. Supplies cycle support and identity collapsing.
 * @returns A deep clone of `data`.
 */
type Structure = <T>(data: T, cache?: WeakMap<object, any>) => T;

/**
 * Performs a deep clone of the given value.
 *
 * ## Cloned (fresh container, own prototype)
 *
 * - Arrays (sparse holes preserved via `in`/`length` copy, no compaction).
 * - Plain objects, class instances and prototype-less objects: own ENUMERABLE keys —
 *   string AND symbol (`Reflect.ownKeys` filtered to enumerable) — are copied; enumerable
 *   getters are invoked exactly once and their returned value is cloned into a plain
 *   property; non-enumerable own properties are still dropped.
 * - `Date` (time value copied), `RegExp` (`source` + `flags`, `lastIndex` resets to 0),
 *   `Map`/`Set` (entries rebuilt, keys and values routed through the cache).
 * - Boxed primitives: `String`/`Number`/`Boolean` re-wrap through their constructor;
 *   boxed `Symbol`/`BigInt` re-wrap through `Object()` (their constructors are not newable).
 *
 * ## Shared by reference (documented leaves)
 *
 * - Functions (a clone would lose their identity/closures), primitives, symbols, bigints.
 * - `WeakMap`: its entries are not enumerable through any baseline-standard iteration API
 *   (issue 0009 Option B's per-type list names Date/RegExp/Map/Set only), so a structural
 *   copy would silently empty it — it is carried over by reference instead.
 *
 * ## Cycles
 *
 * A cyclic plain object/array clones into a cyclic copy (`copy.self === copy`); the same
 * source object reached twice in one tree yields ONE cloned instance (`copy.x === copy.y`).
 *
 * @typeParam T - The type of the value being cloned.
 * @param data - The value to clone.
 * @param cache - Internal per-call cycle cache; pass one only to share state across calls.
 * @returns A clone of `data`: fresh containers for every cloned shape, shared leaves for
 *          functions/primitives/symbols/bigints.
 *
 * @example
 * ```ts
 * const original = { a: [1, 2, { b: 3 }] };
 * const copy = dataClone(original);
 * copy.a[2].b = 99; // does NOT affect original
 * ```
 */
export const dataClone: Structure = (data: any, cache: WeakMap<object, any> = new WeakMap()): any => {
    // Leaves: null, primitives, functions, symbols and bigints. `typeof data !== 'object'`
    // admits functions here on purpose — they are shared by reference (documented contract).
    // WeakMap is a leaf too, handled explicitly below (no baseline iteration API to copy).
    if (data === null || typeof data !== 'object') return data;

    // Cycle guard: a repeat visit returns the copy already built for this source object, so
    // cyclic data clones instead of overflowing and shared sub-trees collapse to one instance.
    const cached = cache.get(data);
    if (cached !== undefined) return cached;

    // Arrays: a manual loop (not `map`) so the fresh container can be cached BEFORE descent,
    // which is what makes cyclic arrays clone. `length` is copied up front and holes are
    // skipped with `in`, preserving sparseness exactly like `map` did.
    if (Array.isArray(data)) {
        const result: any[] = [];
        cache.set(data, result);
        result.length = data.length;
        for (let index = 0; index < data.length; index++) {
            if (index in data) result[index] = dataClone(data[index], cache);
        }
        return result;
    }

    // Date: the time value is copied through the cache, so the same Date seen twice in one
    // tree collapses to a single cloned instance.
    if (data instanceof Date) {
        const result = new Date(data.getTime());
        cache.set(data, result);
        return result;
    }

    // RegExp: source + flags rebuilt. `lastIndex` deliberately resets to 0 (plain `new RegExp`
    // semantics); the mutable cursor is not part of the value contract.
    if (data instanceof RegExp) {
        const result = new RegExp(data.source, data.flags);
        cache.set(data, result);
        return result;
    }

    // Map/Set: rebuilt entry by entry with every key and value routed through the cache, so
    // nested objects inside entries are cloned and entry order is preserved.
    if (data instanceof Map) {
        const result = new Map();
        cache.set(data, result);
        data.forEach((value: any, key: any) => result.set(dataClone(key, cache), dataClone(value, cache)));
        return result;
    }

    if (data instanceof Set) {
        const result = new Set();
        cache.set(data, result);
        data.forEach((value: any) => result.add(dataClone(value, cache)));
        return result;
    }

    // WeakMap: documented leaf. Its entries are not enumerable through any baseline-standard
    // iteration API, and a structural copy would silently empty it, so it is shared as-is
    // (issue 0009 Option B names Date/RegExp/Map/Set only).
    if (data instanceof WeakMap) return data;

    // Boxed String/Number/Boolean: re-wrapped around the unwrapped value through the same
    // wrapper constructor.
    if (data instanceof String || data instanceof Number || data instanceof Boolean) {
        const result = new (data.constructor as any)(data.valueOf());
        cache.set(data, result);
        return result;
    }

    // Boxed Symbol/BigInt: same re-wrap, but through `Object()` — the Symbol/BigInt
    // constructors are not newable. Detected by tag because the constructors are not
    // reliably referenceable across realms/libraries here.
    const tag = Object.prototype.toString.call(data);
    if (tag === '[object Symbol]' || tag === '[object BigInt]') {
        const result = Object(data.valueOf());
        cache.set(data, result);
        return result;
    }

    // Everything else object-shaped — plain objects, class instances, prototype-less objects:
    // same prototype, own enumerable keys (string AND symbol) copied through the cache. The
    // bracket read invokes accessors exactly once and the returned value is cloned into a
    // plain property; non-enumerable own props stay dropped (documented).
    const result = Object.create(Object.getPrototypeOf(data));
    cache.set(data, result);

    for (const key of Reflect.ownKeys(data)) {
        const descriptor = Object.getOwnPropertyDescriptor(data, key);
        if (!descriptor?.enumerable) continue;
        result[key] = dataClone(data[key], cache);
    }

    return result;
};