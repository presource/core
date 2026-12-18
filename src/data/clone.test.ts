import { dataClone } from '@presource/core';

/**
 * Contract source: `src/data/clone.ts` (2026-12-18 rewrite — issue 0009 option B).
 *
 * Cloned into fresh containers (each on its own prototype): arrays, plain objects, class
 * instances, prototype-less objects, Date, RegExp, Map, Set, WeakMap (values only — keys keep
 * identity) and boxed primitives. Shared by reference: functions, primitives, symbols, bigints.
 * Cycles clone successfully through the per-call WeakMap cache, and a source object reached
 * twice in one tree collapses to a single cloned instance.
 */
describe('Data cloning', () => {
    test('Cloning primitive datas', () => {
        expect(dataClone(1)).toBe(1);
        expect(dataClone('apple')).toBe('apple');
    });

    test('Cloning data arrays', () => {
        // Basic Array Check
        expect(dataClone([])).toStrictEqual([]);
        expect(dataClone([1, 2, 3])).toStrictEqual([1, 2, 3]);
    });

    test('Cloning data objects', () => {
        expect(dataClone({})).toMatchObject({});
        expect(dataClone({ a: 'apple' })).toMatchObject({ a: 'apple' });
    });
});

describe('dataClone primitives and nullish values', () => {
    test('should return undefined and null unchanged', () => {
        expect(dataClone(undefined)).toBeUndefined();
        expect(dataClone(null)).toBeNull();
    });

    // Non-finite numbers are primitives: they are returned as-is, not coerced to 0.
    test('should return every primitive form unchanged', () => {
        expect(dataClone(0)).toBe(0);
        expect(dataClone('')).toBe('');
        expect(dataClone(false)).toBe(false);
        expect(dataClone(true)).toBe(true);
        expect(dataClone(-1.5)).toBe(-1.5);
        expect(dataClone(Infinity)).toBe(Infinity);
        expect(dataClone(-Infinity)).toBe(-Infinity);
        expect(dataClone(NaN)).toBe(NaN);
    });

    // BigInt and Symbol are leaves: no container is rebuilt around them.
    test('should return bigint and symbol primitives unchanged', () => {
        const symbol = Symbol('tag');
        expect(dataClone(10n)).toBe(10n);
        expect(dataClone(symbol)).toBe(symbol);
        expect(dataClone({ b: 10n, s: symbol })).toStrictEqual({ b: 10n, s: symbol });
        expect(dataClone({ s: symbol }).s).toBe(symbol);
    });

    // Boxed primitives are CLONED (issue 0009 option B): a fresh wrapper around the same
    // unwrapped value, never the source instance.
    test('should clone boxed primitives into fresh wrappers', () => {
        const boxedString = new String('x');
        const boxedNumber = new Number(7);
        const boxedBoolean = new Boolean(true);

        const clonedString = dataClone(boxedString);
        const clonedNumber = dataClone(boxedNumber);
        const clonedBoolean = dataClone(boxedBoolean);

        expect(clonedString).not.toBe(boxedString);
        expect(clonedNumber).not.toBe(boxedNumber);
        expect(clonedBoolean).not.toBe(boxedBoolean);
        expect(clonedString instanceof String).toBe(true);
        expect(clonedNumber instanceof Number).toBe(true);
        expect(clonedBoolean instanceof Boolean).toBe(true);
        expect(clonedString.valueOf()).toBe('x');
        expect(clonedNumber.valueOf()).toBe(7);
        expect(clonedBoolean.valueOf()).toBe(true);
        // Nested boxed values are cloned too
        expect(dataClone({ v: boxedNumber }).v).not.toBe(boxedNumber);
    });

    // Boxed Symbol/BigInt re-wrap through Object() (their constructors are not newable).
    test('should clone boxed symbol and bigint values', () => {
        const symbol = Symbol('tag');
        const boxedSymbol = Object(symbol);
        const boxedBigInt = Object(10n);

        const clonedSymbol = dataClone(boxedSymbol);
        const clonedBigInt = dataClone(boxedBigInt);

        expect(clonedSymbol).not.toBe(boxedSymbol);
        expect(clonedBigInt).not.toBe(boxedBigInt);
        expect(clonedSymbol.valueOf()).toBe(symbol);
        expect(clonedBigInt.valueOf()).toBe(10n);
    });

    // Functions are not plain objects: they are shared, not copied.
    test('should return functions by reference', () => {
        function declaration() {
            return 1;
        }
        const arrow = () => 2;
        const method = { fn: declaration, arrow };
        const cloned = dataClone(method);

        expect(cloned.fn).toBe(declaration);
        expect(cloned.arrow).toBe(arrow);
        // The surrounding container is still a fresh object.
        expect(cloned).not.toBe(method);
    });
});

describe('dataClone built-in objects (option B: cloned per type)', () => {
    test('should clone a Date into a fresh instance with the same time value', () => {
        const date = new Date('2020-01-02T03:04:05.006Z');

        const cloned = dataClone(date);
        expect(cloned).not.toBe(date);
        expect(cloned instanceof Date).toBe(true);
        expect(cloned.getTime()).toBe(date.getTime());

        const wrapped = { d: date };
        const clonedWrapped = dataClone(wrapped);
        expect(clonedWrapped.d).not.toBe(date);
        expect(clonedWrapped.d.getTime()).toBe(date.getTime());
        expect(clonedWrapped).not.toBe(wrapped);
    });

    // Mutating the cloned Map is invisible in the source: entries are rebuilt, values cloned.
    test('should clone a Map with independently cloned entries', () => {
        const source = { m: new Map<string, any>([['k', { n: 1 }]]) };
        const cloned = dataClone(source);

        expect(cloned.m).not.toBe(source.m);
        expect(cloned.m instanceof Map).toBe(true);
        expect(cloned.m.size).toBe(1);
        expect(cloned.m.get('k')).not.toBe(source.m.get('k'));
        expect(cloned.m.get('k')).toStrictEqual({ n: 1 });
        cloned.m.set('k2', 2);
        expect(source.m.size).toBe(1);
    });

    test('should clone Set and share WeakMap by reference', () => {
        const set = new Set([{ deep: 1 }]);
        const weak = new WeakMap();
        const cloned = dataClone({ set, weak });

        expect(cloned.set).not.toBe(set);
        expect(cloned.set instanceof Set).toBe(true);
        // Set entries are cloned
        expect([...cloned.set][0]).not.toBe(set.values().next().value);
        expect([...cloned.set][0]).toStrictEqual({ deep: 1 });
        // WeakMap is a documented leaf: no baseline iteration API exists to copy its entries,
        // so the very same instance is carried over (issue 0009 Option B names Map/Set only)
        expect(cloned.weak).toBe(weak);
        expect(dataClone(set)).not.toBe(set);
    });

    test('should clone a RegExp with the same source and flags', () => {
        const re = /ab+c/gi;
        const cloned = dataClone(re);

        expect(cloned).not.toBe(re);
        expect(cloned instanceof RegExp).toBe(true);
        expect(cloned.source).toBe('ab+c');
        expect(cloned.flags).toBe('gi');
        expect(dataClone({ re }).re).not.toBe(re);
    });

    // Class instances keep constructor identity (prototype) and clone their own enumerable keys.
    test('should clone class instances preserving their prototype', () => {
        class Widget {
            x = 1;
        }
        const widget = new Widget();
        const nested = { w: widget };
        const list = [widget];

        const clonedNested = dataClone(nested);
        expect(clonedNested.w).not.toBe(widget);
        expect(clonedNested.w instanceof Widget).toBe(true);
        expect(clonedNested.w.x).toBe(1);
        expect(Object.getPrototypeOf(clonedNested.w)).toBe(Widget.prototype);

        const clonedList = dataClone(list);
        expect(clonedList[0]).not.toBe(widget);
        expect(clonedList[0] instanceof Widget).toBe(true);

        const clonedWidget = dataClone(widget);
        expect(clonedWidget).not.toBe(widget);
        expect(clonedWidget instanceof Widget).toBe(true);
    });

    // `Object.create(null)` now clones: a prototype-less result with cloned own keys.
    test('should clone prototype-less objects into fresh prototype-less objects', () => {
        const nullProto: Record<string, any> = Object.create(null);
        nullProto.a = 1;

        const cloned = dataClone(nullProto);
        expect(cloned).not.toBe(nullProto);
        expect(Object.getPrototypeOf(cloned)).toBe(null);
        expect(cloned.a).toBe(1);

        const wrapped = { o: nullProto };
        const clonedWrapped = dataClone(wrapped);
        expect(clonedWrapped.o).not.toBe(nullProto);
        // toStrictEqual also compares prototypes, so the null-prototype shape is asserted
        // key-by-key against a null-proto expectation
        expect(Object.getPrototypeOf(clonedWrapped.o)).toBe(null);
        expect(Object.keys(clonedWrapped.o)).toStrictEqual(['a']);
        expect(clonedWrapped.o.a).toBe(1);
        expect(clonedWrapped).not.toBe(wrapped);
    });
});

describe('dataClone container rebuilding', () => {
    test('should produce a new array instance with independently cloned members', () => {
        const source = [1, { a: 2 }, [3]];
        const cloned = dataClone(source);

        expect(cloned).not.toBe(source);
        expect(cloned).toStrictEqual([1, { a: 2 }, [3]]);
        expect(cloned[1]).not.toBe(source[1]);
        expect(cloned[2]).not.toBe(source[2]);
    });

    test('should produce a new object instance with independently cloned members', () => {
        const source = { a: { b: { c: 1 } } };
        const cloned = dataClone(source);

        expect(cloned).not.toBe(source);
        expect(cloned.a).not.toBe(source.a);
        expect(cloned.a.b).not.toBe(source.a.b);
        expect(Object.getPrototypeOf(cloned)).toBe(Object.prototype);
    });

    // Mutating a deep clone in several places must not touch the source tree.
    test('should be fully independent for array-in-object-in-array after nested mutations', () => {
        const source: any = { a: [1, { b: [2, { c: 3 }] }] };
        const cloned: any = dataClone(source);

        cloned.a[1].b[1].c = 99;
        cloned.a.push('appended');
        cloned.a[1].b.push({ c: 0 });
        cloned.a[1].b[2].c = 7;

        expect(source).toStrictEqual({ a: [1, { b: [2, { c: 3 }] }] });
        expect(cloned).toStrictEqual({ a: [1, { b: [2, { c: 99 }, { c: 7 }] }, 'appended'] });
    });

    // The cache collapses shared references: one source object reached twice yields ONE clone.
    test('should collapse shared references to a single cloned instance', () => {
        const leaf = { l: 1 };
        const source = { a: leaf, b: leaf };
        const cloned = dataClone(source);

        expect(cloned.a).not.toBe(leaf);
        expect(cloned.b).not.toBe(leaf);
        // Cache-aware clone: both slots hold the SAME cloned instance
        expect(cloned.a).toBe(cloned.b);
        expect(cloned).toStrictEqual({ a: { l: 1 }, b: { l: 1 } });
    });

    test('should preserve array holes (sparse arrays) without compacting them', () => {
        const source = [, 1, , 2];
        const cloned = dataClone(source);

        expect(cloned).not.toBe(source);
        expect(cloned.length).toBe(4);
        expect(0 in cloned).toBe(false);
        expect(1 in cloned).toBe(true);
        expect(2 in cloned).toBe(false);
        expect(3 in cloned).toBe(true);
        expect(JSON.stringify(cloned)).toBe('[null,1,null,2]');
    });

    // Symbol keys are copied now (Reflect.ownKeys filtered to enumerable), values cloned.
    test('should keep symbol-keyed properties alongside string keys', () => {
        const key = Symbol('k');
        const nested = { n: 1 };
        const source: any = { [key]: nested, a: 2 };
        const cloned = dataClone(source);

        expect(key in cloned).toBe(true);
        expect(cloned[key]).not.toBe(nested);
        expect(cloned[key]).toStrictEqual({ n: 1 });
        expect(Object.keys(cloned)).toStrictEqual(['a']);
        expect(cloned.a).toBe(2);
    });

    // Key insertion order follows JS own-key order: integer-like keys come first.
    test('should rebuild keys in canonical own-key order', () => {
        const source = { b: 1, a: 2, 0: 3 };
        const cloned = dataClone(source);

        expect(Object.keys(cloned)).toStrictEqual(['0', 'b', 'a']);
        expect(cloned).toStrictEqual({ 0: 3, b: 1, a: 2 });
    });

    test('should deep clone empty containers into fresh instances', () => {
        const source = { e: {}, arr: [], nested: { list: [{}] } };
        const cloned = dataClone(source);

        expect(cloned).toStrictEqual({ e: {}, arr: [], nested: { list: [{}] } });
        expect(cloned.e).not.toBe(source.e);
        expect(cloned.arr).not.toBe(source.arr);
        expect(cloned.nested.list[0]).not.toBe(source.nested.list[0]);
    });
});

describe('dataClone property descriptor handling', () => {
    // The object branch enumerates own keys filtered to ENUMERABLE ones. Accessors are read
    // (invoked) like any other property, while a non-enumerable own property is invisible and
    // silently dropped from the clone.
    test('should invoke enumerable getters once, clone their result, and drop non-enumerable own props', () => {
        const getterValue = { nested: 1 };
        let getterCalls = 0;

        const source: Record<string, any> = {
            plain: 1,
            get getter() {
                getterCalls += 1;
                return getterValue;
            }
        };
        Object.defineProperty(source, 'hidden', { value: 2, enumerable: false });

        const cloned = dataClone(source);

        // The getter ran exactly once — the clone pass does not re-read the source.
        expect(getterCalls).toBe(1);
        // Exact clone shape: enumerable string keys, in own-key order; `hidden` never copied.
        expect(Object.keys(cloned)).toStrictEqual(['plain', 'getter']);
        expect(cloned).toStrictEqual({ plain: 1, getter: { nested: 1 } });
        expect('hidden' in cloned).toBe(false);
        // The accessor RESULT is deep-cloned, so the clone does not alias the returned object.
        expect(cloned.getter).not.toBe(getterValue);
        expect(cloned.getter.nested).toBe(1);
        expect(cloned).not.toBe(source);
    });

    // `Object.create(null)` clones through the generic prototype-preserving branch now: the
    // result is prototype-less and its nested values are visited and cloned.
    test('should clone a prototype-less object and recurse into it', () => {
        const nullProto: Record<string, any> = Object.create(null);
        nullProto.inner = { a: 1 };
        Object.defineProperty(nullProto, 'list', { value: [1, 2], enumerable: false });

        const cloned = dataClone(nullProto);

        expect(cloned).not.toBe(nullProto);
        expect(Object.getPrototypeOf(cloned)).toBe(null);
        // Recursion happens: the nested object is a copy, not the same reference.
        expect(cloned.inner).not.toBe(nullProto.inner);
        expect(cloned.inner).toStrictEqual({ a: 1 });
        // Non-enumerable own props are still dropped
        expect('list' in cloned).toBe(false);
        // A mutation through the clone is invisible in the source.
        cloned.inner.a = 99;
        expect(nullProto.inner).toStrictEqual({ a: 1 });
    });
});

describe('dataClone circular structures', () => {
    // The per-call WeakMap cache clones cyclic data instead of overflowing the stack.
    test('should clone a self-referencing object into a cyclic copy', () => {
        const circular: Record<string, any> = { a: 1 };
        circular.self = circular;

        const copy: any = dataClone(circular);

        expect(copy).not.toBe(circular);
        expect(copy.a).toBe(1);
        // The clone's cycle points at the clone, not the source
        expect(copy.self).toBe(copy);
        expect(copy.self.self).toBe(copy);
    });

    test('should clone a self-referencing array into a cyclic copy', () => {
        const circular: any[] = [];
        circular.push(circular);

        const copy: any[] = dataClone(circular);

        expect(copy).not.toBe(circular);
        expect(copy.length).toBe(1);
        expect(copy[0]).toBe(copy);
    });

    test('should clone mutual cycles across two objects', () => {
        const first: any = { name: 'a' };
        const second: any = { name: 'b' };
        first.other = second;
        second.other = first;

        const copyFirst: any = dataClone(first);

        expect(copyFirst).not.toBe(first);
        expect(copyFirst.other).not.toBe(second);
        expect(copyFirst.other.name).toBe('b');
        // The back-reference points at the cloned first, closing the cycle in the copy
        expect(copyFirst.other.other).toBe(copyFirst);
    });

    // With the cache, the same Date appearing twice in one tree collapses to ONE clone.
    test('should collapse the same Date reached twice into a single cloned instance', () => {
        const date = new Date(0);
        const source = { x: date, y: date };

        const copy = dataClone(source);

        expect(copy.x).not.toBe(date);
        expect(copy.x.getTime()).toBe(0);
        expect(copy.x).toBe(copy.y);
    });

    // A Date cycle is safe because the Date clone is cached before any descent.
    test('should clone the Date behind a hidden reference without overflowing', () => {
        const date = new Date(0);
        const source = { d: date };

        const cloned = dataClone(source);
        expect(cloned.d).not.toBe(date);
        expect(cloned.d.getTime()).toBe(0);
    });
});