import { typeSwitch } from '@presource/core';

// The args shape every matched handler now receives (0007): the dispatch value,
// the parent value, then the eight canonical helpers ALWAYS, then any extra
// declared keys in cases order.
const CANONICAL_KEYS = ['value', 'parentValue', 'string', 'number', 'boolean', 'object', 'array', 'function', 'undefined', 'null'];

describe('Type Switch Checking', () => {
    // Every documented case key routes on the value's runtime type name, and a
    // value with no matching key falls through to `default`.
    test('Checking type returned correctly', () => {
        // Undefined
        expect(
            typeSwitch(undefined, {
                undefined: () => 'invalid'
            })
        ).toBe('invalid');

        // Null
        expect(
            typeSwitch(null, {
                null: () => 'invalid'
            })
        ).toBe('invalid');

        // Checking String Type
        expect(
            typeSwitch('string', {
                string: ({ value }) => value
            })
        ).toBe('string');

        // Object Type
        expect(
            typeSwitch(
                { a: 'a' },
                {
                    object: ({ value }) => value.a
                }
            )
        ).toBe('a');

        // No `string` key is declared, so the unmatched value falls through to `default`
        expect(typeSwitch('a', { default: ({ value }) => value })).toBe('a');
    });

    // Each case below dispatches on the runtime type name of the value and asserts
    // the matched handler is handed that exact value.
    test('Checking nested type are correct', () => {
        // A string primitive routes to the `string` case
        typeSwitch('string', {
            string: ({ value }) => {
                expect(value).toBe('string');
            }
        });
        // A number primitive routes to the `number` case
        typeSwitch(10, {
            number: ({ value }) => {
                expect(value).toBe(10);
            }
        });
        // Both boolean literals route to the `boolean` case
        typeSwitch(true, {
            boolean: ({ value }) => {
                expect(value).toBe(true);
            }
        });
        typeSwitch(false, {
            boolean: ({ value }) => {
                expect(value).toBe(false);
            }
        });

        // A function value routes to the `function` case (compared by identity)
        const func = () => {};
        typeSwitch(func, {
            function: ({ value }) => {
                expect(value).toEqual(func);
            }
        });
    });

    test('Number route switching', () => {
        // The `number` helper reached from the `string` handler re-dispatches 5 into
        // the `number` case, which returns it
        expect(
            typeSwitch('string', {
                number: ({ value }) => value,
                string: ({ number }) => number(5)
            })
        ).toBe(5);

        // A repeat of the case above: the nested helper is always named by its declared
        // case key, so there is no separate short-form spelling to contrast with.
        expect(
            typeSwitch('string', {
                number: ({ value }) => value,
                string: ({ number }) => number(5)
            })
        ).toBe(5);
    });

    // Switching routes
    test('Boolean route switching', () => {
        // The `boolean` helper re-dispatches `true` into the `boolean` case
        expect(
            typeSwitch('string', {
                boolean: ({ value }) => value,
                string: ({ boolean }) => boolean(true)
            })
        ).toBe(true);

        // Same route, opposite literal: the helper forwards `false` instead of `true`
        expect(
            typeSwitch('string', {
                boolean: ({ value }) => value,
                string: ({ boolean }) => boolean(false)
            })
        ).toBe(false);
    });

    // ------------------------------------------------------------------
    // Full dispatch matrix: every documented case key routes by typeName,
    // and each handler receives `{ value, ...nestedHelpers }`.
    // ------------------------------------------------------------------
    test('routes every case key and returns the exact handler result', () => {
        expect(typeSwitch('s', { string: ({ value }) => `STR:${value}` })).toBe('STR:s');
        expect(typeSwitch(7, { number: ({ value }) => `NUM:${value}` })).toBe('NUM:7');
        expect(typeSwitch(true, { boolean: ({ value }) => `BOOL:${value}` })).toBe('BOOL:true');
        expect(typeSwitch([1, 2], { array: ({ value }) => `ARR:${JSON.stringify(value)}` })).toBe('ARR:[1,2]');
        expect(typeSwitch({ a: 1 }, { object: ({ value }) => `OBJ:${JSON.stringify(value)}` })).toBe('OBJ:{"a":1}');
        expect(
            typeSwitch(
                function named() {},
                { function: ({ value }) => `FN:${typeof value}:${value.name}` }
            )
        ).toBe('FN:function:named');
        expect(typeSwitch(undefined, { undefined: () => 'UND' })).toBe('UND');
        expect(typeSwitch(null, { null: () => 'NUL' })).toBe('NUL');
        // Unmatched runtime types (date/symbol) fall through to `default`
        expect(typeSwitch(new Date(0), { default: ({ value }) => `DEF:${value.toISOString()}` })).toBe(
            'DEF:1970-01-01T00:00:00.000Z'
        );
        expect(typeSwitch(Symbol('q'), { default: ({ value }) => `DEF:${String(value)}` })).toBe('DEF:Symbol(q)');
    });

    // 0007 proposal 1: the canonical helpers are materialized unconditionally,
    // so every matched handler sees all of them; declared non-canonical keys
    // ('date', 'wat', 'zzz') are appended as extra helpers in cases order.
    test('injects the canonical helpers always plus one extra per remaining declared key', () => {
        expect(typeSwitch('x', { string: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        expect(typeSwitch(null, { null: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        expect(typeSwitch(undefined, { undefined: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        expect(typeSwitch(1, { number: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        // Unknown keys are treated as extra helpers (they force-route, but they are injected)
        expect(
            typeSwitch('x', {
                string: (args: any) => Object.keys(args),
                date: () => 'D',
                wat: () => 'W',
                zzz: 'literal'
            })
        ).toStrictEqual([...CANONICAL_KEYS, 'date', 'wat', 'zzz']);
    });

    // `value` is passed through unchanged and by identity for reference types.
    test('passes the matched value by identity', () => {
        const array = [1, 2];
        const object = { a: 1 };
        expect(typeSwitch(array, { array: ({ value }) => value === array })).toBe(true);
        expect(typeSwitch(object, { object: ({ value }) => value === object })).toBe(true);
    });

    // A case entry that is not a function is returned verbatim (no invocation, no coercion).
    test('returns non-function case values as-is', () => {
        expect(typeSwitch('x', { string: 'RAW-STRING-VALUE' })).toBe('RAW-STRING-VALUE');
        expect(typeSwitch(1, { number: 99 })).toBe(99);
        expect(typeSwitch(true, { boolean: false })).toBe(false);
        expect(typeSwitch(null, { null: null })).toBe(null);
        expect(typeSwitch([], { array: { hit: true } })).toStrictEqual({ hit: true });
        // The `default` entry may also be a raw value
        expect(typeSwitch(new Date(0), { default: 'DEFAULT-RAW' })).toBe('DEFAULT-RAW');
    });

    // No matching key and no `default` key produces undefined (cases[name] is undefined).
    test('returns undefined when nothing matches and there is no default', () => {
        expect(typeSwitch(new Date(0), { string: () => 'S' })).toBeUndefined();
        expect(typeSwitch('x', {})).toBeUndefined();
        expect(typeSwitch('x', { string: undefined })).toBeUndefined();
        // A cases map that is not a plain object never matches either
        expect(typeSwitch('x', ['a', 'b'] as any)).toBeUndefined();
    });

    // A handler that returns undefined yields undefined even when it does run.
    test('returns undefined from a matched handler that returns nothing', () => {
        let calls = 0;
        const result = typeSwitch('x', {
            string: () => {
                calls += 1;
                return undefined;
            }
        });
        expect(result).toBeUndefined();
        expect(calls).toBe(1);
    });

    // 0006 option B: null-prototype objects have no constructor, typeName() === ''
    // and '' now routes through the '' key / `default` - never the `null` case.
    test('routes null-prototype objects past the null case to default', () => {
        expect(typeSwitch(Object.create(null), { null: () => 'NULLCASE', default: () => 'DEFAULT' })).toBe('DEFAULT');
        // With no `null` key it falls through to default rather than the object case
        expect(typeSwitch(Object.create(null), { object: () => 'OBJECTCASE', default: () => 'DEF' })).toBe('DEF');
        // Without a default the result is undefined
        expect(typeSwitch(Object.create(null), { object: () => 'OBJECTCASE' })).toBeUndefined();
        // An explicit '' case key wins over default for constructor-less values
        expect(typeSwitch(Object.create(null), { '': () => 'EMPTYCASE', default: () => 'DEF' })).toBe('EMPTYCASE');
        // Anonymous-class instances share the '' sentinel and route the same way
        expect(typeSwitch(new (class {})(), { null: () => 'NULLCASE', default: () => 'DEF' })).toBe('DEF');
    });

    // ------------------------------------------------------------------
    // Nested delegation: each helper re-dispatches through the full
    // match-or-`default` logic with `{ value: forwarded, parentValue: parent }`,
    // so the parent value survives under `parentValue` (0007 proposal 3).
    // ------------------------------------------------------------------
    test('nested helper re-dispatches with the forwarded value replacing args.value', () => {
        expect(
            typeSwitch('outer', {
                number: ({ value }) => `N:${value}`,
                string: ({ number }) => number(5)
            })
        ).toBe('N:5');
        // Extra arguments beyond the first are ignored by the helper signature
        expect(
            typeSwitch('outer', {
                number: ({ value }) => value,
                string: ({ number }) => number(1, 2, 3)
            })
        ).toBe(1);
        // 0007 flip: called with no argument the forwarded value is undefined,
        // which now ROUTES like any other value - no `undefined`/`default` key
        // is declared, so nothing matches and the helper resolves to undefined
        expect(
            typeSwitch('outer', {
                number: ({ value }) => `N:${JSON.stringify(value)}`,
                string: ({ number }) => number()
            })
        ).toBeUndefined();
        // Full args shape observed inside the delegated handler: parentValue keeps
        // the original, value is the forwarded one
        expect(
            typeSwitch('ORIG', {
                number: (args) => Object.keys(args).map((key) => `${key}=${JSON.stringify(args[key] === 'ORIG')}`),
                string: ({ number }) => number(5)
            })
        ).toStrictEqual([
            'value=false',
            'parentValue=true',
            'string=false',
            'number=false',
            'boolean=false',
            'object=false',
            'array=false',
            'function=false',
            'undefined=false',
            'null=false'
        ]);
    });

    // 0007 proposals 1 + 3: parent-value visibility after one and two levels.
    test('nested handlers read the parent value from args.parentValue', () => {
        // One level: parentValue is the top-level input
        expect(
            typeSwitch('TOP', {
                number: ({ parentValue }) => parentValue,
                string: ({ number }) => number(1)
            })
        ).toBe('TOP');
        // Two levels: parentValue is the IMMEDIATE parent (here the number 1
        // dispatched one level up), not the root value
        expect(
            typeSwitch('L1', {
                string: (args: any) => (args.value === 'L1' ? args.number(1) : `${args.value}<${args.parentValue}`),
                number: (args: any) => args.string('L2')
            })
        ).toBe('L2<1');
    });

    test('nested helper receives the sibling helpers so chains keep working', () => {
        // The outer handler simply returns whatever the nested helper returned (sync pass-through)
        expect(
            typeSwitch('A', {
                string: ({ number }) => number(1),
                number: ({ value }) => `N:${value}`
            })
        ).toBe('N:1');
        // A -> number(1) -> number handler calls string('B') -> string handler
        expect(
            typeSwitch('A', {
                string: (args: any) => (args.value === 'A' ? args.number(1) : `S:${args.value}`),
                number: (args: any) => args.string('B')
            })
        ).toBe('S:B');
        // Same-type nesting still receives the replaced value
        expect(
            typeSwitch(1, {
                number: (args: any) => (args.value === 1 ? args.number(2) : `N2:${args.value}`)
            })
        ).toBe('N2:2');
        expect(
            typeSwitch('x', {
                number: ({ value }) => ({ value, helper: typeof (value as any) === 'number' }),
                string: ({ number }) => number(5)
            })
        ).toStrictEqual({ value: 5, helper: true });
    });

    // Every nested helper kind forwards through the same mechanism.
    test('supports nested delegation for all remaining case kinds', () => {
        expect(
            typeSwitch('x', {
                null: ({ value }) => `N:${JSON.stringify(value)}`,
                undefined: ({ value }) => `U:${JSON.stringify(value)}`,
                string: ({ null: nullHelper, undefined: undefinedHelper }) => [nullHelper(null), undefinedHelper(undefined)]
            })
        ).toStrictEqual(['N:null', 'U:undefined']);

        expect(
            typeSwitch('x', {
                array: ({ value }) => `ARR:${JSON.stringify(value)}`,
                object: ({ value }) => `OBJ:${JSON.stringify(value)}`,
                function: ({ value }) => `FN:${(value as any)()}`,
                string: ({ array, object, function: functionHelper }) => [
                    array([1]),
                    object({ z: 1 }),
                    functionHelper(() => 'called')
                ]
            })
        ).toStrictEqual(['ARR:[1]', 'OBJ:{"z":1}', 'FN:called']);

        // `default` is also available as a nested helper when the key exists
        expect(
            typeSwitch('x', {
                default: ({ value }) => `DEF:${JSON.stringify(value)}`,
                string: ({ default: defaultHelper }) => defaultHelper('via-default')
            })
        ).toBe('DEF:"via-default"');
    });

    // 0007 proposal 1: undeclared canonical names never throw - they resolve
    // through `default`. Only the non-canonical `default` key itself is absent
    // when undeclared (it is not part of the canonical eight).
    test('undeclared canonical helpers resolve through default; absent default key still throws', () => {
        // No `number` key and no default: the helper resolves to undefined
        expect(typeSwitch('x', { string: ({ number }: any) => number(5) })).toBeUndefined();
        // With a default declared, the undeclared `number` helper lands on it
        expect(
            typeSwitch('x', { string: (args: any) => args.number(2), default: ({ value }: any) => `D:${value}` })
        ).toBe('D:2');
        // `default` is not canonical: calling it when undeclared is still a TypeError
        expect(() => typeSwitch('x', { string: (args: any) => args.default(1) })).toThrow(/is not a function/);
    });

    // 0007 proposal 2: extra declared keys keep their forced routing, and a
    // static (non-function) extra value comes back raw through the helper -
    // the top-level rule at the dispatch level (0007 proposal 4).
    test('extra declared keys force-route; static extra values return raw through helpers', () => {
        // 'date' is not a canonical type name: the helper dispatches to the
        // declared `date` case regardless of the forwarded value
        expect(
            typeSwitch('x', {
                string: ({ date }: any) => date(new Date(0)),
                date: ({ value }: any) => value.toISOString()
            })
        ).toBe('1970-01-01T00:00:00.000Z');
        // A static extra value returned through its helper matches the top-level raw rule
        expect(typeSwitch('x', { string: ({ wat }: any) => wat(1), wat: 'W-RAW' })).toBe('W-RAW');
    });
});

/**
 * Perf-wave contract pins for the reworked dispatcher.
 *
 * The args object is built EAGERLY - `value` and `parentValue` first, then the
 * eight canonical helper closures in fixed order, then one closure per remaining
 * declared case key - so its shape is deterministic (the shape assertions below
 * lock it in). The lazy `Object.defineProperty` and lazy `Proxy` args variants
 * both measured slower (0.63x and 0.07x-0.12x on the nested / spread paths) and
 * are gone.
 *
 * What changed with 0007, and is pinned here:
 * - a non-callable (static) case returns without building args, so it reads ONLY
 *   the matched case value;
 * - helpers capture `cases` lazily, so a function case reads the matched value
 *   ONCE (the lookup) and no other key at build time;
 * - nested delegation routes through the full match-or-`default` logic and hands
 *   a static case value back raw instead of throwing.
 */
describe('Type Switch Args Shape And Dispatch Side Effects', () => {
    test('Args keys, symbols, prototype and descriptors match the eager build', () => {
        let args: any;

        typeSwitch(42, {
            number: (received: any) => {
                args = received;
                return 'n';
            },
            string: () => 's'
        } as any);

        // `value` and `parentValue` are inserted first, then the canonical helpers
        expect(Object.keys(args)).toEqual(CANONICAL_KEYS);
        expect(Object.getOwnPropertySymbols(args)).toEqual([]);
        expect(Object.getPrototypeOf(args)).toBe(Object.prototype);
        expect({ ...args }).toStrictEqual({
            value: 42,
            parentValue: undefined,
            string: expect.any(Function),
            number: expect.any(Function),
            boolean: expect.any(Function),
            object: expect.any(Function),
            array: expect.any(Function),
            function: expect.any(Function),
            undefined: expect.any(Function),
            null: expect.any(Function)
        });
        expect(Object.getOwnPropertyDescriptor(args, 'value')).toEqual({ value: 42, writable: true, enumerable: true, configurable: true });
        expect(Object.getOwnPropertyDescriptor(args, 'parentValue')).toEqual({ value: undefined, writable: true, enumerable: true, configurable: true });

        const helper = Object.getOwnPropertyDescriptor(args, 'number')!;
        expect(typeof helper.value).toBe('function');
        expect({ writable: helper.writable, enumerable: helper.enumerable, configurable: helper.configurable }).toEqual({ writable: true, enumerable: true, configurable: true });
    });

    test('Integer extra case keys sort first (JS object key order), then canonical, then the rest in cases order', () => {
        // A lower-cased class name resolves through typeName(), so the `a` case matches
        class a {}

        const keys = typeSwitch(new a(), {
            2: () => 'two',
            a: (args: any) => Object.keys(args),
            string: () => 's',
            B: () => 'b'
        } as any);

        // '2' is an array-index-like key: JS enumerates integer keys before string
        // keys regardless of insertion order
        expect(keys).toEqual(['2', ...CANONICAL_KEYS, 'a', 'B']);
    });

    test('Nested delegation hands the next case a fresh args object carrying the new value', () => {
        const result = typeSwitch(42, {
            number: ({ string }: any) => string('x'),
            string: ({ value }: any) => [value, typeof value]
        } as any);

        expect(result).toEqual(['x', 'string']);
    });

    test('A nullish extra case value comes back raw through the helper (top-level rule)', () => {
        // `date: null` matches the forced lookup and, being non-callable, is
        // returned raw - no longer the old `caseHandler?.()` undefined
        expect(typeSwitch(42, { number: (args: any) => args.date(), date: null } as any)).toBeNull();
    });

    test('Delegating to a static case value returns the raw value (0007 proposal 4)', () => {
        // `string: 'static'` is legal at the top level; through a helper it now
        // matches the same raw rule instead of throwing `caseHandler is not a function`
        const cases = { number: (args: any) => args.string('x'), string: 'static' } as any;

        expect(typeSwitch(42, cases)).toBe('static');
    });

    test('A static case reads only the matched case value and never builds args', () => {
        const reads: string[] = [];
        const cases = {
            get number() {
                reads.push('number');
                return 99;
            },
            get string() {
                reads.push('string');
                return () => 's';
            }
        };

        expect(typeSwitch(42, cases as any)).toBe(99);
        expect(reads).toEqual(['number']);
    });

    test('A function case reads only the matched case value (helpers capture cases lazily)', () => {
        const reads: string[] = [];
        const cases = {
            get number() {
                reads.push('number');
                return (args: any) => args.value;
            },
            get string() {
                reads.push('string');
                return () => 's';
            }
        };

        expect(typeSwitch(42, cases as any)).toBe(42);
        expect(reads).toEqual(['number']);
    });

    test('Handlers may delete and add args members; added keys enumerate last', () => {
        expect(typeSwitch(42, { number: (args: any) => { delete args.string; return ['string' in args, typeof args.string]; }, string: () => 's' } as any)).toEqual([false, 'undefined']);
        expect(typeSwitch(42, { number: (args: any) => { args.extra = 'E'; return Object.keys(args); }, string: () => 's' } as any)).toEqual([...CANONICAL_KEYS, 'extra']);
    });

    test('An unmatched value with no default case returns undefined', () => {
        expect(typeSwitch(42, { string: () => 's' } as any)).toBeUndefined();
    });
});
