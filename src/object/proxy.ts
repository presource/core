/**
 * Object proxy utility.
 *
 * Wraps an object (or any callable target) in a JavaScript Proxy, intercepting
 * property `get` and `set` operations with custom trigger callbacks.
 *
 * Hot-path shape: the params object is only built when a trigger is actually
 * registered, so plain pass-through reads and writes pay no allocation at all.
 */

import { isInvalid } from '../is';

/** Arguments passed to proxy trigger callbacks. */
type Arguments<T> = {
    /** The property value (for `get`) or the value being assigned (for `set`). */
    value: any;
    /** The property key being accessed. */
    key: string;
    /** The underlying object being proxied. */
    object: T;
    /** The proxy trap that fired: `"get"`, `"set"` or `"delete"`. */
    method: string;
    /** Short-hand alias for `object`. */
    o: T;
    /** Short-hand alias for `value`. */
    v: any;
    /** Short-hand alias for `key`. */
    k: string;
    /** Short-hand alias for `method`. */
    m: string;
};

/** Optional get/set/delete interceptors for the proxy. */
type Triggers<T> = {
    /** Invoked on property read. Return a value to override the default. */
    get?: (args: Arguments<T>) => any;
    /**
     * Invoked on property write. The return value decides what happens to the assignment:
     * - `false`: veto — the trap returns false and the strict-mode assignment throws.
     * - `true`: accept — the ordinary assignment (`object[key] = value`) is performed.
     * - `null`/`undefined`: accept WITHOUT the default assignment (the trigger owns the write).
     * - any other (non-boolean) value: that value is assigned instead (`object[key] = result`),
     *   which is what a "spy and rewrite" trigger wants.
     */
    set?: (args: Arguments<T>) => any;
    /**
     * Invoked on property delete. Return `false` to veto (the trap returns false and the
     * strict-mode `delete` throws); anything else lets the deletion proceed on the target.
     */
    delete?: (args: Arguments<T>) => any;
};

/**
 * Wraps an object in a JavaScript Proxy with configurable `get`, `set` and `delete`
 * interceptors.
 *
 * @typeParam T - The type of the underlying object.
 * @param item - The object to proxy.
 * @param triggers - Optional `get`/`set`/`delete` trigger callbacks.
 * @returns A Proxy instance wrapping `item`.
 */
export const objectProxy = <T extends { [key: string]: any }>(item: T, triggers: Triggers<T>): T => {
    return new Proxy(item, {
        // get trap
        get: (object: T, key: string | symbol) => {
            const strKey = key as string;
            // The get trigger is read per access (not hoisted) on purpose: the trigger
            // object stays mutable after the proxy is built, matching the previous behaviour.
            const callback = triggers.get;

            // No interceptor: behave like an ordinary read. Skipping the params object removes the
            // discarded first read as well, so an accessor property now fires once instead of twice
            // (plain data properties are unaffected, which is every in-repo consumer of this path).
            if (!callback) return object[strKey];

            const method = 'get';
            // The stored value, read before the trigger is given control
            const value = object[strKey];
            // A fresh params object per access: a trigger may retain it, so it must never be
            // reused between accesses (deferred contract change)
            const params: any = {
                key: strKey,
                value,
                object,
                method,
                // Short aliases for the same four entries, so a trigger can destructure either spelling
                k: strKey,
                v: value,
                o: object,
                m: method
            };

            // Whatever the trigger returns is what the caller reads — it may hand back a wrapped or
            // derived value instead of the raw `value` above
            return callback(params);
        },

        // set trap
        set: (object: T, key: string | symbol, value: any) => {
            const strKey = key as string;
            // The set trigger is read per access for the same reason as in the `get` trap above
            const callback = triggers.set;

            // If no callback for set is set then do the ordinary assignment, with no params object
            if (!callback) {
                (object as any)[strKey] = value;
                return true;
            }

            const method = 'set';
            // Fresh params per access, same contract as in the `get` trap above
            const params: any = {
                key: strKey,
                value,
                object,
                method,

                k: strKey,
                v: value,
                o: object,
                m: method
            };

            // Run the trigger; its return value decides what happens to the assignment.
            const result = callback(params);
            // An explicit `false` vetoes the write: the trap reports failure and the
            // strict-mode assignment throws. This is the documented veto channel.
            if (result === false) return false;
            // Nullish means "no opinion": accept without a default assignment — the trigger
            // owns the write (or deliberately drops it). This is the historical contract
            // every in-repo trigger (alias, observe, dataList) relies on.
            if (isInvalid(result)) return true;
            // `true` accepts AND performs the ordinary assignment.
            if (result === true) {
                (object as any)[strKey] = value;
                return true;
            }
            // Any other non-boolean return is the value to assign ("spy and rewrite").
            (object as any)[strKey] = result;
            return true;
        },

        // delete trap
        deleteProperty: (object: T, key: string | symbol) => {
            const strKey = key as string;
            // The delete trigger is read per access for the same reason as in the other traps
            const callback = triggers.delete;

            // No interceptor: perform the ordinary deletion, with no params object
            if (!callback) return Reflect.deleteProperty(object, key);

            const method = 'delete';
            // The stored value, read before the trigger is given control
            const value = (object as any)[strKey];
            // Fresh params per access, same contract as in the `get`/`set` traps above
            const params: any = {
                key: strKey,
                value,
                object,
                method,

                k: strKey,
                v: value,
                o: object,
                m: method
            };

            // Run the trigger; only an explicit `false` vetoes, anything else deletes
            const result = callback(params);
            if (result === false) return false;
            return Reflect.deleteProperty(object, key);
        }
    });
};
