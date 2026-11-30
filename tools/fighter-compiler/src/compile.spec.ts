import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ARCHETYPES, PUNCH_TYPES, parseFighterLibrary } from '@shadowboxing/game-core';
import { describe, expect, it } from 'vitest';
import { CSV_HEADER } from '../test/helpers';
import { AliasError, parseAliases } from './aliases';
import { compileFighters, EmptyLibraryError } from './compile';
import { FighterCsvError } from './rows';
import { serializeLibrary } from './serialize';

const fixture = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../test/fixtures/${name}`, import.meta.url)), 'utf8');

const sampleCsv = fixture('sample.csv');
const sampleAliases = parseAliases(JSON.parse(fixture('aliases.sample.json')));

const compileSample = () => compileFighters(sampleCsv, sampleAliases);

describe('compileFighters on sample.csv', () => {
  const { library, skipped } = compileSample();

  it('produces a library that passes parseFighterLibrary', () => {
    expect(() => parseFighterLibrary(JSON.parse(serializeLibrary(library)))).not.toThrow();
    expect(library.fighters).toHaveLength(9);
  });

  it('covers every archetype', () => {
    expect(new Set(library.fighters.map((f) => f.archetype))).toEqual(new Set(ARCHETYPES));
  });

  it('keeps targets and punchMix sums at 1 ± 0.01 after rounding', () => {
    for (const fighter of library.fighters) {
      const targets = Object.values(fighter.targets).reduce((sum, v) => sum + v, 0);
      const mix = PUNCH_TYPES.reduce((sum, type) => sum + fighter.punchMix[type], 0);
      expect(Math.abs(targets - 1)).toBeLessThanOrEqual(0.01);
      expect(Math.abs(mix - 1)).toBeLessThanOrEqual(0.01);
    }
  });

  it('lists skipped fighters with their reasons', () => {
    expect(skipped.map((s) => [s.sourceId, s.code])).toEqual([
      ['fx-010', 'NO_ALIAS'],
      ['fx-011', 'LOW_FIGHT_MINUTES'],
      ['fx-012', 'LOW_DISTANCE_SHARE'],
      ['fx-013', 'NO_TARGET_STRIKES'],
    ]);
  });

  it('sorts fighters by id and derives ids and names from aliases', () => {
    const ids = library.fighters.map((f) => f.id);
    expect(ids).toEqual([...ids].sort());
    const hank = library.fighters.find((f) => f.id === 'hank-hammer');
    expect(hank?.name).toBe('Hank Hammer');
    expect(hank?.stance).toBe('orthodox');
  });

  it('maps Switch to orthodox and Southpaw to southpaw', () => {
    expect(library.fighters.find((f) => f.id === 'sam-switch')?.stance).toBe('orthodox');
    expect(library.fighters.find((f) => f.id === 'cal-counter')?.stance).toBe('southpaw');
  });

  it('never leaks names or sourceIds from the CSV into the output', () => {
    const text = serializeLibrary(library);
    const rows = sampleCsv.trim().split('\n').slice(1);
    for (const row of rows) {
      const sourceId = row.split(',')[0]!;
      expect(text).not.toContain(sourceId);
    }
    expect(text).not.toMatch(/Source/);
  });
});

describe('determinism', () => {
  it('gives identical text on two runs', () => {
    expect(serializeLibrary(compileSample().library)).toBe(
      serializeLibrary(compileSample().library),
    );
  });

  it('does not depend on the order of CSV rows', () => {
    const [header, ...rows] = sampleCsv.trim().split('\n');
    const shuffled = [header, ...[...rows].reverse()].join('\n');
    const original = compileSample();
    const reordered = compileFighters(shuffled, sampleAliases);
    expect(serializeLibrary(reordered.library)).toBe(serializeLibrary(original.library));
    expect(reordered.skipped).toEqual(original.skipped);
  });

  it('accepts CRLF line breaks', () => {
    const crlf = sampleCsv.replace(/\n/g, '\r\n');
    expect(serializeLibrary(compileFighters(crlf, sampleAliases).library)).toBe(
      serializeLibrary(compileSample().library),
    );
  });
});

describe('serializeLibrary (§5.6)', () => {
  const text = serializeLibrary(compileSample().library);

  it('uses 2-space indent, a trailing newline and no timestamps', () => {
    expect(text.startsWith('{\n  "format": "sbx-fighters",\n  "v": 1,\n  "fighters": [\n')).toBe(
      true,
    );
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('writes numbers with at most 3 decimal places', () => {
    const numbers = text.match(/-?\d+\.\d+/g) ?? [];
    expect(numbers.length).toBeGreaterThan(0);
    for (const number of numbers) {
      expect(number.split('.')[1]!.length).toBeLessThanOrEqual(3);
    }
  });

  it('orders fighter keys canonically', () => {
    const fighter = (JSON.parse(text) as { fighters: object[] }).fighters[0]!;
    expect(Object.keys(fighter)).toEqual([
      'id',
      'name',
      'stance',
      'archetype',
      'params',
      'targets',
      'punchMix',
    ]);
    expect(Object.keys((fighter as { punchMix: object }).punchMix)).toEqual([...PUNCH_TYPES]);
  });
});

describe('compileFighters errors and edge cases', () => {
  const row = (id: string, extra = '') =>
    `${id},Name ${id},Orthodox,3,45,3,55,1,100,10,3,60,30,10,90,5,5${extra}`;
  const csv = (...rows: string[]) => [CSV_HEADER, ...rows].join('\n');
  const alias = (...entries: [string, string][]) =>
    Object.fromEntries(entries.map(([id, name]) => [id, { name }]));

  it('compiles a single fighter with params 0.5', () => {
    const { library } = compileFighters(csv(row('a')), alias(['a', 'Solo Joe']));
    expect(library.fighters[0]?.params).toEqual({
      tempo: 0.5,
      accuracy: 0.5,
      power: 0.5,
      defense: 0.5,
      aggression: 0.5,
    });
    expect(library.fighters[0]?.archetype).toBe('technician');
  });

  it('skips fighters without alias', () => {
    const { library, skipped } = compileFighters(csv(row('a'), row('b')), alias(['a', 'Solo Joe']));
    expect(library.fighters.map((f) => f.id)).toEqual(['solo-joe']);
    expect(skipped).toEqual([expect.objectContaining({ sourceId: 'b', code: 'NO_ALIAS' })]);
  });

  it('rejects duplicate aliases and duplicate ids', () => {
    expect(() =>
      compileFighters(csv(row('a'), row('b')), alias(['a', 'Joe'], ['b', 'Joe'])),
    ).toThrow(AliasError);
    expect(() =>
      compileFighters(csv(row('a'), row('b')), alias(['a', 'Joe Fist'], ['b', 'joe-fist'])),
    ).toThrow(/duplicate id "joe-fist"/);
  });

  it('reports CSV errors with the row number', () => {
    expect(() => compileFighters(csv(row('a'), row('a')), alias(['a', 'Joe']))).toThrow(
      /row 3: duplicate sourceId/,
    );
    expect(() => compileFighters(csv(row('a'), row('b')).replace('3,45', 'x,45'), {})).toThrow(
      FighterCsvError,
    );
  });

  it('throws EmptyLibraryError carrying the skipped list when nothing is left', () => {
    try {
      compileFighters(csv(row('a')), {});
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EmptyLibraryError);
      expect((error as EmptyLibraryError).skipped).toHaveLength(1);
    }
  });

  it('applies config overrides', () => {
    const aliases = alias(['a', 'Joe'], ['b', 'Bob']);
    expect(compileFighters(csv(row('a'), row('b')), aliases).library.fighters).toHaveLength(2);
    expect(() =>
      compileFighters(csv(row('a'), row('b')), aliases, { filters: { minFightMinutes: 500 } }),
    ).toThrow(EmptyLibraryError);
  });
});
