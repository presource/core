import { isEmpty, isEmptyArray, isEmptyObject } from '@presource/core';

describe('isEmpty', () => {
    test('Testing isEmptyArray', () => {
        expect(isEmptyArray([])).toBe(true);
        expect(isEmptyArray([[]])).toBe(true);
        expect(isEmptyArray([[], [], []])).toBe(true);
        expect(isEmptyArray([{}])).toBe(true);
        expect(isEmptyArray([1])).toBe(false);
    });

    test('Testing isEmptyObject', () => {
        expect(isEmptyObject({})).toBe(true);
        expect(isEmptyObject({ a: 1, b: 2 })).toBe(false);
        // nullish leaves are EMPTY under the 0008 contract (nullish fast path), so every
        // leaf here is empty and the object is empty
        expect(isEmptyObject({ a: null, b: undefined })).toBe(true);
        // Can also check nesting validations
        expect(isEmptyObject({ a: {} })).toBe(true);
        expect(isEmptyObject({ a: { b: { c: {} } } })).toBe(true);
        // By Default. Empty string is empty
        expect(isEmptyObject({ a: { b: { c: { d: '' } } } })).toBe(true);
    });

    // Major testing isEmpty
    test('isEmpty main function', () => {
        // These are basic format
        expect(isEmpty('')).toBe(true);
        expect(isEmpty(' ')).toBe(true);
        expect(isEmpty([])).toBe(true);
        expect(isEmpty({})).toBe(true);
        expect(isEmpty(NaN)).toBe(true);

        expect(isEmpty('a')).toBe(false);
        expect(isEmpty('1')).toBe(false);
    });

    // ------------------------------------------------------------------
    // Per-type criteria (typeSwitch dispatch): number => isNaN, string => trim,
    // array/object => recursive emptiness, nullish => fast-path true, everything
    // else => `!input` (docs/issues/0008 contract flip).
    // ------------------------------------------------------------------
    test('numbers are only empty when NaN', () => {
        // 0 stays NON-empty: the number branch (isNaN) is kept per 0008 proposal item 1
        // ("keeping the four special-cased branches"). The issue's acceptance list names
        // isEmpty(0) true, but its own {a:0} → false row and "recursive rules unchanged"
        // clause only hold together with the isNaN rule — see the resolution note in
        // empty.ts's JSDoc.
        expect(isEmpty(0)).toBe(false);
        expect(isEmpty(-0)).toBe(false);
        expect(isEmpty(1)).toBe(false);
        expect(isEmpty(-1.5)).toBe(false);
        expect(isEmpty(Infinity)).toBe(false);
        expect(isEmpty(-Infinity)).toBe(false);
        expect(isEmpty(NaN)).toBe(true);
        // Boxed numbers route through the number case: isNaN() coerces the wrapper
        expect(isEmpty(new Number(5))).toBe(false);
        expect(isEmpty(new Number(NaN))).toBe(true);
    });

    test('strings are empty when whitespace-only', () => {
        expect(isEmpty('')).toBe(true);
        expect(isEmpty(' ')).toBe(true);
        expect(isEmpty('   ')).toBe(true);
        expect(isEmpty('\n\t ')).toBe(true);
        expect(isEmpty('a')).toBe(false);
        expect(isEmpty(' a ')).toBe(false);
        expect(isEmpty('0')).toBe(false);
        // Boxed strings behave like primitives here (String.prototype.trim is callable)
        expect(isEmpty(new String(''))).toBe(true);
        expect(isEmpty(new String('x'))).toBe(false);
    });

    test('arrays are empty only when every element is empty (recursive)', () => {
        expect(isEmpty([])).toBe(true);
        expect(isEmpty([[]])).toBe(true);
        expect(isEmpty([[[]]])).toBe(true);
        expect(isEmpty([NaN])).toBe(true);
        expect(isEmpty(['  '])).toBe(true);
        expect(isEmpty([{}])).toBe(true);
        expect(isEmpty([{ a: {} }])).toBe(true);
        expect(isEmpty([{ a: [] }])).toBe(true);
        expect(isEmpty([{ a: '' }])).toBe(true);
        // nullish / falsy leaves ARE empty under the 0008 contract (fast path + `!input`),
        // so an all-falsy array is empty — the `[null] → depends on the chosen nullish
        // rule` row of the acceptance criteria, stated here: nullish counts as empty.
        expect(isEmpty([null])).toBe(true);
        expect(isEmpty([undefined])).toBe(true);
        expect(isEmpty([false])).toBe(true);
        expect(isEmpty([0n])).toBe(true);
        // 0 is NOT empty (the isNaN number branch is kept), so [0] stays non-empty
        expect(isEmpty([0])).toBe(false);
        expect(isEmpty([1])).toBe(false);
        expect(isEmpty([[1]])).toBe(false);
        expect(isEmpty([{ a: 0 }])).toBe(false);
        expect(isEmpty([{ a: null, b: 1 }])).toBe(false);
    });

    test('objects are empty only when every property value is empty (recursive)', () => {
        expect(isEmpty({})).toBe(true);
        expect(isEmpty({ a: {} })).toBe(true);
        expect(isEmpty({ a: { b: [] } })).toBe(true);
        expect(isEmpty({ a: { b: { c: {} } } })).toBe(true);
        expect(isEmpty({ a: { b: { c: { d: '' } } } })).toBe(true);
        expect(isEmpty({ a: '' })).toBe(true);
        expect(isEmpty({ a: NaN })).toBe(true);
        expect(isEmpty({ a: [] })).toBe(true);
        expect(isEmpty({ a: [''] })).toBe(true);
        expect(isEmpty({ a: [{ b: '' }] })).toBe(true);
        expect(isEmpty({ a: { b: [] }, c: '' })).toBe(true);
        // Nullish / falsy values are empty (0008 contract), so these objects are empty too
        expect(isEmpty({ a: null })).toBe(true);
        expect(isEmpty({ a: undefined })).toBe(true);
        expect(isEmpty({ a: false })).toBe(true);
        expect(isEmpty({ a: { b: null } })).toBe(true);
        expect(isEmpty({ a: { b: false } })).toBe(true);
        // 0 is NOT empty (isNaN branch kept), so {a:0} stays non-empty — the acceptance
        // row "{a:0} → false" that pins the number branch against the isEmpty(0) bullet
        expect(isEmpty({ a: 0 })).toBe(false);
        expect(isEmpty({ a: 'x' })).toBe(false);
        expect(isEmpty({ a: ['x'] })).toBe(false);
        expect(isEmpty({ a: { b: { c: 0 } } })).toBe(false);
        expect(isEmpty({ a: { b: null }, c: 1 })).toBe(false);
    });

    // The default branch is `!input` (docs/issues/0008 proposal item 1): falsy values
    // are EMPTY and truthy non-collections are NOT — the exact inverse of the old
    // `!!input` quirk. Nullish values answer via the isInvalid fast path before dispatch.
    test('non-collection values follow the falsiness contract', () => {
        expect(isEmpty(null)).toBe(true);
        expect(isEmpty(undefined)).toBe(true);
        expect(isEmpty(true)).toBe(false);
        expect(isEmpty(false)).toBe(true);
        expect(isEmpty(10n)).toBe(false);
        expect(isEmpty(0n)).toBe(true);
        expect(isEmpty(Symbol('s'))).toBe(false);
        expect(isEmpty(new Date(0))).toBe(false);
        expect(isEmpty(/a/)).toBe(false);
        expect(isEmpty(new Map())).toBe(false);
        expect(isEmpty(new Set())).toBe(false);
        // Math is NOT a default-branch value: typeName is 'object', and it has no own
        // enumerable keys, so the recursive object rule answers true (unchanged from the
        // old suite — it never went through the fallback)
        expect(isEmpty(Math)).toBe(true);
        expect(isEmpty(() => {})).toBe(false);
        expect(isEmpty(class Sample {})).toBe(false);
        expect(isEmpty(Promise.resolve())).toBe(false);
        expect(isEmpty(new Error('x'))).toBe(false);
        // Boxed false: typeSwitch names it 'boolean' (no case declared in isEmpty) =>
        // default => !input; the wrapper object is truthy => NOT empty
        expect(isEmpty(new Boolean(false))).toBe(false);
    });

    // A null-prototype object has no constructor, so typeSwitch routes it to the
    // (missing) `null` case and the default branch decides: `!input` => false — it is a
    // truthy object, hence NON-empty (the 0008 fast path settles nullish only; the
    // own-properties acceptance row is the second line, cross-link 0006).
    test('null-prototype objects answer by falsiness, not by their keys', () => {
        expect(isEmpty(Object.create(null))).toBe(false);
        expect(isEmpty(Object.assign(Object.create(null), { a: 1 }))).toBe(false);
    });
});

describe('isEmptyArray', () => {
    // Recursion happens through isEmpty(), so nested emptiness is transitive.
    test('recurses through nested arrays and objects', () => {
        expect(isEmptyArray([[], [{}]])).toBe(true);
        expect(isEmptyArray([[[]]])).toBe(true);
        expect(isEmptyArray(['  '])).toBe(true);
        expect(isEmptyArray([{ a: {} }])).toBe(true);
        expect(isEmptyArray([[], 0])).toBe(false);
        expect(isEmptyArray([1, [2]])).toBe(false);
        expect(isEmptyArray(['a'])).toBe(false);
        // nullish / falsy elements are empty under the 0008 contract
        expect(isEmptyArray([null])).toBe(true);
        expect(isEmptyArray([undefined])).toBe(true);
        expect(isEmptyArray([false, null, undefined])).toBe(true);
    });

    // Shape rule (docs/issues/0008 proposal item 3): only real arrays are traversed.
    // A wrong-shape value answers `false` by rule — no more length/index accidents.
    test('non-array inputs are wrong-shape and report non-empty', () => {
        expect(isEmptyArray({})).toBe(false);
        expect(isEmptyArray(new Set())).toBe(false);
        expect(isEmptyArray('')).toBe(false);
        expect(isEmptyArray('ab')).toBe(false);
        expect(isEmptyArray(5)).toBe(false);
        expect(isEmptyArray(() => {})).toBe(false);
    });

    // Nullish inputs are EMPTY (docs/issues/0008): the old TypeError on
    // `arrayEach(null)` is gone — the isInvalid guard answers before iteration.
    test('nullish inputs are empty instead of throwing', () => {
        expect(isEmptyArray(undefined)).toBe(true);
        expect(isEmptyArray(null)).toBe(true);
    });
});

describe('isEmptyObject', () => {
    test('recurses through nested objects and arrays', () => {
        expect(isEmptyObject({ a: { b: { c: {} } } })).toBe(true);
        expect(isEmptyObject({ a: [{ b: '' }] })).toBe(true);
        expect(isEmptyObject({ a: { b: [] }, c: '' })).toBe(true);
        expect(isEmptyObject({ a: [0] })).toBe(false);
        expect(isEmptyObject({ a: { b: { c: 0 } } })).toBe(false);
        expect(isEmptyObject({ a: 'x' })).toBe(false);
        // nullish values are empty under the 0008 contract
        expect(isEmptyObject({ a: null })).toBe(true);
        expect(isEmptyObject({ a: null, b: false })).toBe(true);
    });

    // Shape rule (docs/issues/0008 proposal item 3): non-null objects are traversed
    // (Object.keys drives the loop — arrays enumerate indexes, null-prototype objects
    // enumerate their own keys); every other shape answers `false` by rule.
    test('non-object inputs follow the shape rule', () => {
        expect(isEmptyObject([])).toBe(true);
        expect(isEmptyObject([1])).toBe(false);
        expect(isEmptyObject('')).toBe(false);
        expect(isEmptyObject('ab')).toBe(false);
        expect(isEmptyObject(new Set())).toBe(true);
        expect(isEmptyObject(Object.create(null))).toBe(true);
        expect(isEmptyObject(Object.assign(Object.create(null), { a: '' }))).toBe(true);
        expect(isEmptyObject(Object.assign(Object.create(null), { a: 'x' }))).toBe(false);
        expect(isEmptyObject(5)).toBe(false);
        expect(isEmptyObject(() => {})).toBe(false);
    });

    // Nullish inputs are EMPTY (docs/issues/0008): the old TypeError on
    // `Object.keys(null)` is gone — the isInvalid guard answers before iteration.
    test('nullish inputs are empty instead of throwing', () => {
        expect(isEmptyObject(undefined)).toBe(true);
        expect(isEmptyObject(null)).toBe(true);
    });
});
