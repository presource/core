import { arrayWrapper } from '@presource/core';

/**
 * `select` contract (src/array/wrapper/methods/select.ts).
 *
 * `select` compiles the request into a predicate at CALL time and appends it to a
 * PRIVATE CLONE of `config.filter`, returning a NEW wrapper over the SAME element
 * array. The whole documented request union is honored: number (exact index),
 * string (keys.ts keyword set), boolean (truthiness), function (user predicate),
 * array (union of sub-criteria), null/undefined (omitted — accept all). Any other
 * request type throws a TypeError naming the type, immediately — not lazily.
 */
describe('Array Wrapper Select Function', () => {
    const $array = arrayWrapper();
    const sample = ['apple', 'banana', 'cat', 'dog'];

    test('number request filters to that single index', () => {
        expect($array(sample).select(0).get()).toStrictEqual(['apple']);
        expect($array(sample).select(3).get()).toStrictEqual(['dog']);
        // Index outside the array matches nothing
        expect($array(sample).select(99).get()).toStrictEqual([]);
        expect($array(sample).select(0).keys()).toStrictEqual([0]);
        expect($array(sample).select(99).count()).toBe(0);
    });

    test('array request unions its numeric sub-criteria', () => {
        expect($array(sample).select([0, 2]).get()).toStrictEqual(['apple', 'cat']);
        // Result order comes from keys() ascending sort, not from the criteria order
        expect($array(sample).select([2, 0]).get()).toStrictEqual(['apple', 'cat']);
        // Repeated sub-criteria collapse
        expect($array(sample).select([0, 0, 2]).get()).toStrictEqual(['apple', 'cat']);
        expect($array(sample).select([0, 2]).keys()).toStrictEqual([0, 2]);
        expect($array(sample).select([0, 2]).count()).toBe(2);
        // Ten-plus elements keep ascending order (the order keys.ts's single ascending
        // collection pass produces)
        const twelve = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        expect($array(twelve).select([0, 10, 11]).get()).toStrictEqual([0, 10, 11]);
    });

    test('string request filters by the keys.ts keyword set', () => {
        // Same keywords as keys(): odd/even are index traits, valid/invalid value traits
        expect($array(sample).select('odd').get()).toStrictEqual(['banana', 'dog']);
        expect($array(sample).select('even').get()).toStrictEqual(['apple', 'cat']);
        expect($array(sample).select('odd').keys()).toStrictEqual([1, 3]);
        expect($array(sample).select('even').count()).toBe(2);

        const mixed = ['apple', null, undefined, 'banana'];
        expect($array(mixed).select('valid').get()).toStrictEqual(['apple', 'banana']);
        expect($array(mixed).select('invalid').get()).toStrictEqual([null, undefined]);

        // Unknown keyword ('all', 'bogus', '') matches NOTHING — the keys.ts rule that
        // an unrecognized keyword contributes no match (used to accept everything here)
        expect($array(sample).select('all').get()).toStrictEqual([]);
        expect($array(sample).select('bogus').keys()).toStrictEqual([]);
        expect($array(sample).select('').get()).toStrictEqual([]);
    });

    test('boolean request matches element truthiness', () => {
        // keys.ts boolean semantics: `value === !!element`
        expect($array(sample).select(true).get()).toStrictEqual(['apple', 'banana', 'cat', 'dog']);
        // Every sample element is truthy, so `false` selects none
        expect($array(sample).select(false).get()).toStrictEqual([]);
        const mixed = ['apple', 0, '', null, 'banana'];
        expect($array(mixed).select(true).get()).toStrictEqual(['apple', 'banana']);
        expect($array(mixed).select(false).get()).toStrictEqual([0, '', null]);
    });

    test('nullish requests are the omitted request and accept everything', () => {
        // `default: () => true` survives ONLY for an omitted (null/undefined) request
        expect($array(sample).select(null).get()).toStrictEqual(['apple', 'banana', 'cat', 'dog']);
        expect($array(sample).select(undefined).get()).toStrictEqual(['apple', 'banana', 'cat', 'dog']);
        expect($array(sample).select(null).count()).toBe(4);
    });

    test('callback request filters through the user predicate', () => {
        // Previously `default: () => true` kept every element for a callback request
        expect($array([1, 2, 3]).select(() => false).get()).toStrictEqual([]);
        expect($array(sample).select(() => true).count()).toBe(4);
        expect($array(sample).select(({ value }) => value === 'banana').get()).toStrictEqual(['banana']);
        expect($array(sample).select(({ index }) => index < 2).keys()).toStrictEqual([0, 1]);
        // The predicate also receives the wrapper params as its second argument
        let seenParams: any = null;
        const narrowed = $array(sample).select((data: any, params: any) => {
            seenParams = params;
            return data.index === 1;
        });
        expect(narrowed.get()).toStrictEqual(['banana']);
        expect(seenParams.element).toBe(sample);
        expect(typeof seenParams.wrapper).toBe('function');
        // A truthy non-boolean return is coerced deterministically
        expect($array(sample).select((() => 'yes') as any).count()).toBe(4);
    });

    test('array request evaluates string and boolean sub-criteria without throwing', () => {
        // The old implementation called undeclared string/boolean helpers => lazy TypeError
        expect($array(sample).select(['apple']).get()).toStrictEqual([]);
        expect($array(sample).select([true, false]).get()).toStrictEqual(['apple', 'banana', 'cat', 'dog']);
        expect($array(sample).select([false]).get()).toStrictEqual([]);
        // Mixed list: index 2 matches, the 'apple' keyword never matches
        expect($array(sample).select([2, 'apple']).get()).toStrictEqual(['cat']);
        // Keyword + number union across the keys.ts keyword set
        expect($array(sample).select(['odd', 2]).get()).toStrictEqual(['banana', 'cat', 'dog']);
        // Filtering is compiled at select() time; an empty array iterates nothing
        expect($array([]).select(['apple']).get()).toStrictEqual([]);
        // An empty criteria array matches nothing, so every element is filtered out
        expect($array(sample).select([]).get()).toStrictEqual([]);
    });

    test('unsupported request and criterion types throw at select() time', () => {
        // "Fail loudly": the throw happens on the select() CALL, not at the next read
        expect(() => $array(sample).select({} as any)).toThrow(TypeError);
        expect(() => $array(sample).select({} as any)).toThrow("arrayWrapper select: unsupported request type 'object'");
        // Same inside an array request: sub-criteria are number/string/boolean only
        expect(() => $array(sample).select([{} as any])).toThrow("arrayWrapper select: unsupported array criterion type 'object'");
        expect(() => $array(sample).select([(() => false)] as any)).toThrow(TypeError);
        // Even an unvisited wrapper throws eagerly (no elements needed)
        expect(() => $array([]).select({} as any)).toThrow(TypeError);
    });

    test('chained selects compose as AND', () => {
        // Index 0 must satisfy both predicates; index 2 only satisfies the second
        expect($array(sample).select(0).select(2).get()).toStrictEqual([]);
        expect($array(sample).select(0).select(0).get()).toStrictEqual(['apple']);
        expect($array(sample).select([0, 2]).select([1, 2]).get()).toStrictEqual(['cat']);
        expect($array(sample).select([0, 2]).select([1, 2]).keys()).toStrictEqual([2]);
        // A never-matching keyword chained onto a filter empties it ('all' matches nothing)
        expect($array(sample).select(1).select('all').get()).toStrictEqual([]);
        // Composing keywords: even AND odd is the empty set
        expect($array(sample).select('even').select('odd').get()).toStrictEqual([]);
    });

    test('a derived wrapper does not corrupt the parent wrapper', () => {
        const parent = $array(sample);
        const derived = parent.select(1);
        // The root config has no `filter` key, so select()'s clone fallback builds a fresh array
        expect(derived.get()).toStrictEqual(['banana']);
        expect(parent.get()).toStrictEqual(['apple', 'banana', 'cat', 'dog']);
        expect(parent.keys()).toStrictEqual([0, 1, 2, 3]);
        // The derived wrapper shares the same element reference and is a distinct instance
        expect(derived.keys()).toStrictEqual([1]);
    });

    test('a parent filter array is cloned, never shared with its children', () => {
        // select() clones `config.filter` before pushing, so a child select() narrows
        // the child ONLY — the parent keeps its own result (was: parent narrowed to [])
        const parent = $array(sample).select(0);
        expect(parent.get()).toStrictEqual(['apple']);
        const child = parent.select(2);
        expect(child.get()).toStrictEqual([]);
        expect(parent.get()).toStrictEqual(['apple']);
        expect(parent.keys()).toStrictEqual([0]);

        // A caller-supplied config array is never mutated by select() either
        const filters: ((data: any) => boolean)[] = [(data: any) => data.index < 3];
        const seeded = $array(sample, { filter: filters });
        expect(seeded.keys()).toStrictEqual([0, 1, 2]);
        seeded.select(0);
        expect(seeded.keys()).toStrictEqual([0, 1, 2]);
        expect(seeded.select(0).keys()).toStrictEqual([0]);
        expect(filters).toHaveLength(1);
    });

    test('select feeds each, keys and remove without mutating the source', () => {
        const source = [...sample];
        const visited: string[] = [];
        // select([0, 2]) narrows the visit to indexes 0 and 2
        $array(source)
            .select([0, 2])
            .each((data) => {
                visited.push(data.value);
            });
        expect(visited).toStrictEqual(['apple', 'cat']);

        $array(source).select(0).remove();
        // select never mutates; remove() on the derived wrapper splices the shared array
        expect(source).toStrictEqual(['banana', 'cat', 'dog']);
    });

    test('removal through a filtered wrapper respects the active filter', () => {
        const twelve = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        const source = [...twelve];
        $array(source).select([0, 11]).remove();
        expect(source).toStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });
});