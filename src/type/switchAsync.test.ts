import { typeSwitchAsync } from '@presource/core';

// The args shape every matched handler now receives (0007): the dispatch value,
// the parent value, then the eight canonical helpers ALWAYS, then any extra
// declared keys in cases order. Mirrors src/type/switch.test.ts.
const CANONICAL_KEYS = ['value', 'parentValue', 'string', 'number', 'boolean', 'object', 'array', 'function', 'undefined', 'null'];

describe('Type Switch in Async format', () => {
    test('Value is returned correctly with undefined', async () => {
        const result = await typeSwitchAsync(undefined, {
            undefined: async () => 'invalid'
        });
        expect(result).toBe('invalid');
    });

    test('value is returned correctly with null', async () => {
        const result = await typeSwitchAsync(null, {
            null: async () => 'invalid'
        });
        expect(result).toBe('invalid');
    });
});

describe('Type Switch Checking', () => {
    // Every documented case key routes on the value's runtime type name, and a
    // value with no matching key falls through to `default`.
    test('Checking type returned correctly', async () => {
        // Checking String Type
        expect(
            await typeSwitchAsync('string', {
                string: async ({ value }) => value
            })
        ).toBe('string');

        // Object Type
        expect(
            await typeSwitchAsync(
                { a: 'a' },
                {
                    object: async ({ value }) => value.a
                }
            )
        ).toBe('a');

        // No `string` key is declared, so the unmatched value falls through to `default`
        expect(await typeSwitchAsync('a', { default: async ({ value }) => value })).toBe('a');
    });

    // Each case below dispatches on the runtime type name of the value and asserts
    // the matched handler is handed that exact value. Handlers may be async or sync.
    test('Checking nested type are correct', async () => {
        // A string primitive routes to the `string` case
        await typeSwitchAsync('string', {
            string: async ({ value }) => {
                expect(value).toBe('string');
            }
        });
        // A number primitive routes to the `number` case
        await typeSwitchAsync(10, {
            number: async ({ value }) => {
                expect(value).toBe(10);
            }
        });
        // Both boolean literals route to the `boolean` case (sync handlers here)
        await typeSwitchAsync(true, {
            boolean: ({ value }) => {
                expect(value).toBe(true);
            }
        });
        await typeSwitchAsync(false, {
            boolean: ({ value }) => {
                expect(value).toBe(false);
            }
        });

        // A function value routes to the `function` case (compared by identity)
        const func = () => {};
        await typeSwitchAsync(func, {
            function: ({ value }) => {
                expect(value).toEqual(func);
            }
        });
    });

    test('Number route switching', async () => {
        // The `number` helper reached from the `string` handler re-dispatches 5 into
        // the `number` case, which returns it
        expect(
            await typeSwitchAsync('string', {
                number: ({ value }) => value,
                string: async ({ number }) => number(5)
            })
        ).toBe(5);

        // A repeat of the case above: the nested helper is always named by its declared
        // case key, so there is no separate short-form spelling to contrast with.
        expect(
            await typeSwitchAsync('string', {
                number: ({ value }) => value,
                string: async ({ number }) => number(5)
            })
        ).toBe(5);
    });

    // Switching routes
    test('Boolean route switching', async () => {
        // The `boolean` helper re-dispatches `true` into the `boolean` case
        expect(
            await typeSwitchAsync('string', {
                boolean: ({ value }) => value,
                string: ({ boolean }) => boolean(true)
            })
        ).toBe(true);

        // Same route, opposite literal: the helper forwards `false` instead of `true`
        expect(
            await typeSwitchAsync('string', {
                boolean: ({ value }) => value,
                string: ({ boolean }) => boolean(false)
            })
        ).toBe(false);
    });

    test('non-function case value returned directly', async () => {
        const result = await typeSwitchAsync('hello', {
            string: 'it is a string'
        });
        expect(result).toBe('it is a string');
    });

    test('default fallback with non-function value', async () => {
        const result = await typeSwitchAsync(42, {
            default: 'fallback value'
        });
        expect(result).toBe('fallback value');
    });

    // ------------------------------------------------------------------
    // Async contract: the dispatcher is an `async` function, so every
    // outcome (including a raw non-function case value) is wrapped in a promise.
    // ------------------------------------------------------------------
    test('always returns a promise, even for raw case values', async () => {
        const raw = typeSwitchAsync('x', { string: 'RAW' });
        expect(raw).toBeInstanceOf(Promise);
        expect(await raw).toBe('RAW');

        const unmatched = typeSwitchAsync(new Date(0), { string: () => 'S' });
        expect(unmatched).toBeInstanceOf(Promise);
        expect(await unmatched).toBeUndefined();
    });

    // Full dispatch matrix mirroring the synchronous variant.
    test('routes every case key and awaits async handlers', async () => {
        expect(await typeSwitchAsync('s', { string: async ({ value }) => `STR:${value}` })).toBe('STR:s');
        expect(await typeSwitchAsync(7, { number: async ({ value }) => `NUM:${value}` })).toBe('NUM:7');
        expect(await typeSwitchAsync(true, { boolean: async ({ value }) => `BOOL:${value}` })).toBe('BOOL:true');
        expect(await typeSwitchAsync([1, 2], { array: async ({ value }) => `ARR:${JSON.stringify(value)}` })).toBe(
            'ARR:[1,2]'
        );
        expect(await typeSwitchAsync({ a: 1 }, { object: async ({ value }) => `OBJ:${JSON.stringify(value)}` })).toBe(
            'OBJ:{"a":1}'
        );
        expect(
            await typeSwitchAsync(
                function named() {},
                { function: async ({ value }) => `FN:${typeof value}:${value.name}` }
            )
        ).toBe('FN:function:named');
        expect(await typeSwitchAsync(undefined, { undefined: async () => 'UND' })).toBe('UND');
        expect(await typeSwitchAsync(null, { null: async () => 'NUL' })).toBe('NUL');
        expect(
            await typeSwitchAsync(new Date(0), { default: async ({ value }) => `DEF:${value.toISOString()}` })
        ).toBe('DEF:1970-01-01T00:00:00.000Z');
        expect(await typeSwitchAsync(Symbol('q'), { default: async ({ value }) => `DEF:${String(value)}` })).toBe(
            'DEF:Symbol(q)'
        );
    });

    // Sync handlers are supported too: `await` simply resolves the plain return value.
    test('awaits plain (non-async) handlers the same way', async () => {
        expect(await typeSwitchAsync('s', { string: ({ value }) => `STR:${value}` })).toBe('STR:s');
        expect(await typeSwitchAsync(7, { number: ({ value }) => value + 1 })).toBe(8);
    });

    // A case entry that is not a function is returned verbatim, without awaiting anything.
    test('returns non-function case values as-is', async () => {
        expect(await typeSwitchAsync('x', { string: 'RAW-STRING-VALUE' })).toBe('RAW-STRING-VALUE');
        expect(await typeSwitchAsync(1, { number: 99 })).toBe(99);
        expect(await typeSwitchAsync(true, { boolean: false })).toBe(false);
        expect(await typeSwitchAsync(null, { null: null })).toBe(null);
        expect(await typeSwitchAsync([], { array: { hit: true } })).toStrictEqual({ hit: true });
    });

    // No matching key and no `default` key resolves to undefined.
    test('resolves undefined when nothing matches and there is no default', async () => {
        expect(await typeSwitchAsync(new Date(0), { string: () => 'S' })).toBeUndefined();
        expect(await typeSwitchAsync('x', {})).toBeUndefined();
        expect(await typeSwitchAsync('x', ['a', 'b'] as any)).toBeUndefined();
    });

    // 0007 proposal 1: the canonical helpers are materialized unconditionally;
    // declared non-canonical keys are appended as extra helpers in cases order.
    test('injects the canonical helpers always plus one extra per remaining declared key', async () => {
        expect(await typeSwitchAsync('x', { string: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        expect(await typeSwitchAsync(null, { null: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        expect(await typeSwitchAsync(undefined, { undefined: (args) => Object.keys(args) })).toStrictEqual(CANONICAL_KEYS);
        expect(
            await typeSwitchAsync('x', {
                string: (args: any) => Object.keys(args),
                date: () => 'D',
                wat: () => 'W'
            })
        ).toStrictEqual([...CANONICAL_KEYS, 'date', 'wat']);
    });

    // 0006 option B: '' (constructor-less) routes through the '' key / `default`,
    // never the `null` case.
    test('routes null-prototype objects past the null case to default', async () => {
        expect(
            await typeSwitchAsync(Object.create(null), { null: async () => 'NULLCASE', default: async () => 'DEFAULT' })
        ).toBe('DEFAULT');
        expect(await typeSwitchAsync(Object.create(null), { object: () => 'OBJECTCASE', default: () => 'DEF' })).toBe(
            'DEF'
        );
        // An explicit '' case key wins over default for constructor-less values
        expect(await typeSwitchAsync(Object.create(null), { '': () => 'EMPTYCASE', default: () => 'DEF' })).toBe('EMPTYCASE');
    });

    // ------------------------------------------------------------------
    // Nested delegation: each helper is an async callback that re-dispatches
    // through the full match-or-`default` logic with the forwarded value and
    // the parent value under `parentValue` (0007 proposal 3).
    // ------------------------------------------------------------------
    test('nested async helper awaits the delegated handler', async () => {
        expect(
            await typeSwitchAsync('A', {
                string: async (args: any) => (args.value === 'A' ? await args.number(1) : `S:${args.value}`),
                number: async (args: any) => await args.string('B')
            })
        ).toBe('S:B');

        // Single hop, awaited
        expect(
            await typeSwitchAsync('outer', {
                number: async ({ value }) => `N:${value}`,
                string: async ({ number }) => await number(5)
            })
        ).toBe('N:5');

        // The nested helper always returns a promise, so an unawaited outer handler still
        // resolves because the dispatcher itself awaits the handler result.
        expect(
            await typeSwitchAsync('outer', {
                number: (args: any) => `N:${args.value}`,
                string: (args: any) => args.number(1)
            })
        ).toBe('N:1');

        // Only the first forwarded argument is used
        expect(
            await typeSwitchAsync('outer', {
                number: ({ value }) => value,
                string: async ({ number }) => await number(1, 2, 3)
            })
        ).toBe(1);

        // 0007 flip: a missing argument forwards undefined, which ROUTES like any
        // other value - no `undefined`/`default` key is declared, so the helper
        // resolves to undefined instead of force-hitting the `number` handler
        expect(
            await typeSwitchAsync('outer', {
                number: ({ value }) => `N:${JSON.stringify(value)}`,
                string: async ({ number }) => await number()
            })
        ).toBeUndefined();
    });

    // 0007 proposals 1-3: parent-value visibility and undeclared-name routing
    // (async mirror of the sync suite).
    test('nested handlers read parentValue and undeclared names hit default', async () => {
        // One level: parentValue is the top-level input
        expect(
            await typeSwitchAsync('TOP', {
                number: ({ parentValue }) => parentValue,
                string: async ({ number }) => await number(1)
            })
        ).toBe('TOP');
        // Two levels: parentValue is the IMMEDIATE parent (here the number 1
        // dispatched one level up), not the root value
        expect(
            await typeSwitchAsync('L1', {
                string: async (args: any) => (args.value === 'L1' ? await args.number(1) : `${args.value}<${args.parentValue}`),
                number: async (args: any) => await args.string('L2')
            })
        ).toBe('L2<1');
        // Undeclared canonical name with a default declared: default receives the value
        expect(
            await typeSwitchAsync('x', { string: async (args: any) => await args.number(2), default: async ({ value }: any) => `D:${value}` })
        ).toBe('D:2');
        // Extra declared keys keep forced routing; static extra values return raw
        expect(
            await typeSwitchAsync('x', {
                string: async ({ date }: any) => await date(new Date(0)),
                date: async ({ value }: any) => value.toISOString()
            })
        ).toBe('1970-01-01T00:00:00.000Z');
        expect(await typeSwitchAsync('x', { string: async ({ wat }: any) => await wat(1), wat: 'W-RAW' } as any)).toBe('W-RAW');
    });

    // Nested helpers for the remaining case kinds.
    test('supports nested delegation for all remaining case kinds', async () => {
        expect(
            await typeSwitchAsync('x', {
                null: async ({ value }) => `N:${JSON.stringify(value)}`,
                undefined: async ({ value }) => `U:${JSON.stringify(value)}`,
                string: async ({ null: nullHelper, undefined: undefinedHelper }) => [
                    await nullHelper(null),
                    await undefinedHelper(undefined)
                ]
            })
        ).toStrictEqual(['N:null', 'U:undefined']);

        expect(
            await typeSwitchAsync('x', {
                array: async ({ value }) => `ARR:${JSON.stringify(value)}`,
                object: async ({ value }) => `OBJ:${JSON.stringify(value)}`,
                function: async ({ value }) => `FN:${await (value as any)()}`,
                string: async ({ array, object, function: functionHelper }) => [
                    await array([1]),
                    await object({ z: 1 }),
                    // 0007: the helper ROUTES the forwarded value by its own type,
                    // so a sync arrow matches the declared `function` key...
                    await functionHelper(() => 'called'),
                    // ...while an async function resolves to 'asyncfunction', which
                    // is undeclared here (and there is no default) -> undefined
                    await functionHelper(async () => 'called')
                ]
            })
        ).toStrictEqual(['ARR:[1]', 'OBJ:{"z":1}', 'FN:called', undefined]);

        expect(
            await typeSwitchAsync('x', {
                default: async ({ value }) => `DEF:${JSON.stringify(value)}`,
                string: async ({ default: defaultHelper }) => await defaultHelper('via-default')
            })
        ).toBe('DEF:"via-default"');
    });

    // 0007 proposal 1: undeclared canonical names resolve through `default`
    // (or undefined) instead of rejecting; the non-canonical `default` key is
    // still absent when undeclared.
    test('undeclared canonical helpers resolve instead of rejecting; absent default key still rejects', async () => {
        expect(await typeSwitchAsync('x', { string: ({ number }: any) => number(5) })).toBeUndefined();
        await expect(typeSwitchAsync('x', { string: (args: any) => args.default(1) })).rejects.toThrow(
            /is not a function/
        );
    });
});

/**
 * Perf-wave contract pins for the async dispatcher.
 *
 * Mirrors the sync contract: the args object is built eagerly (`value` and
 * `parentValue` first, then the eight canonical helper closures, then one per
 * remaining declared key), the nested helpers still return promises, and a
 * non-callable case value - nested or top-level - comes back raw (0007
 * proposal 4) instead of rejecting with the old `caseHandler is not a function`
 * TypeError.
 */
describe('Type Switch Async Args Shape And Dispatch Side Effects', () => {
    test('Awaited handler receives the same eager args shape', async () => {
        let args: any;

        await typeSwitchAsync(42, {
            number: async (received: any) => {
                args = received;
            },
            string: () => 's'
        } as any);

        expect(Object.keys(args)).toEqual(CANONICAL_KEYS);
        expect(Object.getOwnPropertySymbols(args)).toEqual([]);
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
    });

    test('Integer extra case keys sort first (JS object key order), then canonical, then the rest in cases order', async () => {
        class a {}

        const keys = await typeSwitchAsync(new a(), {
            2: () => 'two',
            a: (args: any) => Object.keys(args),
            string: () => 's',
            B: () => 'b'
        } as any);

        // '2' is an array-index-like key: JS enumerates integer keys before string
        // keys regardless of insertion order
        expect(keys).toEqual(['2', ...CANONICAL_KEYS, 'a', 'B']);
    });

    test('Nested helpers still return promises and resolve to the delegated result', async () => {
        let delegated: any;

        await typeSwitchAsync(42, {
            number: (args: any) => {
                delegated = args.string('x');
                return delegated;
            },
            string: async ({ value }: any) => `s=${value}`
        } as any);

        expect(delegated instanceof Promise).toBe(true);
        expect(await delegated).toBe('s=x');
    });

    test('A static case value delegated to resolves raw (0007 proposal 4)', async () => {
        expect(await typeSwitchAsync(42, { number: (args: any) => args.string('x'), string: 'static' } as any)).toBe('static');
    });

    test('A nullish extra case value resolves raw through the helper (top-level rule)', async () => {
        expect(await typeSwitchAsync(42, { number: (args: any) => args.date(), date: null } as any)).toBeNull();
    });

    test('A static case reads only the matched case value and never builds args', async () => {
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

        expect(await typeSwitchAsync(42, cases as any)).toBe(99);
        expect(reads).toEqual(['number']);
    });

    test('Handlers may delete and add args members; added keys enumerate last', async () => {
        expect(await typeSwitchAsync(42, { number: async (args: any) => { delete args.string; return ['string' in args, typeof args.string]; }, string: () => 's' } as any)).toEqual([false, 'undefined']);
        expect(await typeSwitchAsync(42, { number: async (args: any) => { args.extra = 'E'; return Object.keys(args); }, string: () => 's' } as any)).toEqual([...CANONICAL_KEYS, 'extra']);
    });
});
