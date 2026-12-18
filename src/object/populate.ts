/**
 * Object populate utility.
 *
 * Populates an object with values from a secondary data source, preserving the
 * original reference: every own enumerable string key of the source is assigned
 * onto the target in place, and the target itself is handed back.
 */
import { objectEach } from './each';

/** Signature for the populate function. */
type ObjectPopulate = <T, P>(referencedObject: T, populationData: P) => T;

/**
 * Populates `referencedObject` with the values of `populationData`, in place.
 *
 * Every own enumerable STRING key of `populationData` is assigned onto `referencedObject`
 * (an existing key is overwritten; symbol keys are skipped, matching the `objectEach` walk
 * the rest of the module family uses). The target keeps its identity and is returned, so
 * callers can chain or keep a stable reference. Use `objectFill` to fill only MISSING keys
 * and `objectUpdate` for the `Object.assign` flavour (symbol keys included).
 *
 * @param referencedObject - The object populated in place.
 * @param populationData - The source whose own enumerable string keys are copied over.
 * @returns The same `referencedObject` reference, now carrying the populated values.
 * @throws {TypeError} `objectEach: object is null or undefined` when `populationData` is
 *         nullish (the underlying walk's named guard).
 */
export const objectPopulate: ObjectPopulate = <T, P>(referencedObject: T, populationData: P): T => {
    // The walk is the whole contract: one assignment per own enumerable string key, in
    // `Object.keys` order, straight onto the target. No clone, no key filtering.
    objectEach(populationData as { [key: string]: any }, ({ key, value }) => {
        (referencedObject as { [key: string]: any })[key] = value;
    });

    // The populated reference itself — never a copy — so the caller's identity survives.
    return referencedObject;
};