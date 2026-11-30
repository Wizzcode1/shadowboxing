import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ARCHETYPES,
  FighterLibraryParseError,
  STANCES,
  parseFighterLibrary,
  type FighterLibrary,
} from '../src/index';

const SAMPLE_PATH = new URL('./fixtures/fighters.sample.json', import.meta.url);

function loadSample(): FighterLibrary {
  return JSON.parse(readFileSync(SAMPLE_PATH, 'utf8')) as FighterLibrary;
}

/** Returns a deep copy of the sample with `mutate` applied, typed loosely to allow invalid data. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sampleWith(mutate: (library: any) => void): unknown {
  const library = structuredClone(loadSample());
  mutate(library);
  return library;
}

function parseError(json: unknown): string {
  try {
    parseFighterLibrary(json);
  } catch (error) {
    expect(error).toBeInstanceOf(FighterLibraryParseError);
    return (error as Error).message;
  }
  throw new Error('expected parseFighterLibrary to throw');
}

describe('parseFighterLibrary', () => {
  it('accepts the sample library', () => {
    const library = parseFighterLibrary(loadSample());
    expect(library.fighters.map((fighter) => fighter.id)).toEqual([
      'dex-volley',
      'hank-hammer',
      'sol-riposte',
    ]);
  });

  it('sample covers different archetypes and both stances', () => {
    const library = parseFighterLibrary(loadSample());
    const archetypes = new Set(library.fighters.map((fighter) => fighter.archetype));
    const stances = new Set(library.fighters.map((fighter) => fighter.stance));
    expect(archetypes.size).toBe(library.fighters.length);
    expect([...archetypes].every((archetype) => ARCHETYPES.includes(archetype))).toBe(true);
    expect([...stances].sort()).toEqual([...STANCES].sort());
  });

  it('accepts sums within the tolerance and ignores unknown top-level fields', () => {
    const json = sampleWith((library) => {
      library.extra = true;
      library.fighters[0].targets = { head: 0.6, body: 0.3, legs: 0.11 };
    });
    expect(() => parseFighterLibrary(json)).not.toThrow();
  });

  it('rejects a wrong format', () => {
    const message = parseError(sampleWith((library) => (library.format = 'sbx-pose')));
    expect(message).toContain('format:');
  });

  it('rejects a wrong version', () => {
    expect(parseError(sampleWith((library) => (library.v = 2)))).toContain('v:');
  });

  it('rejects an empty fighter list', () => {
    expect(parseError(sampleWith((library) => (library.fighters = [])))).toContain('fighters:');
  });

  it('rejects a non-object input', () => {
    expect(parseError(null)).toContain('(root)');
  });

  it.each([
    ['params', 'tempo', 1.2, 'fighters[1].params.tempo'],
    ['params', 'defense', -0.1, 'fighters[1].params.defense'],
    ['targets', 'body', 1.5, 'fighters[1].targets.body'],
    ['punchMix', 'JAB', -0.01, 'fighters[1].punchMix.JAB'],
  ])('rejects %s.%s = %s outside [0, 1]', (group, key, value, path) => {
    const message = parseError(sampleWith((library) => (library.fighters[1][group][key] = value)));
    expect(message).toContain(`${path}:`);
  });

  it('rejects a punchMix that does not sum to 1', () => {
    const message = parseError(sampleWith((library) => (library.fighters[2].punchMix.JAB += 0.05)));
    expect(message).toContain('fighters[2].punchMix: shares must sum to 1');
  });

  it('rejects targets that do not sum to 1', () => {
    const message = parseError(
      sampleWith((library) => (library.fighters[0].targets = { head: 0.5, body: 0.2, legs: 0.1 })),
    );
    expect(message).toContain('fighters[0].targets: shares must sum to 1');
  });

  it.each(['Dex-Volley', 'dex_volley', 'dex--volley', '-dex', 'dex-', ''])(
    'rejects invalid id %j',
    (id) => {
      const message = parseError(sampleWith((library) => (library.fighters[0].id = id)));
      expect(message).toContain('fighters[0].id:');
    },
  );

  it('rejects a duplicated id', () => {
    const message = parseError(
      sampleWith((library) => (library.fighters[2].id = library.fighters[0].id)),
    );
    expect(message).toContain('fighters[2].id: duplicate id "dex-volley"');
  });

  it('rejects an unknown punch type', () => {
    const message = parseError(
      sampleWith((library) => {
        library.fighters[1].punchMix.SPINNING_BACKFIST = 0;
      }),
    );
    expect(message).toContain('fighters[1].punchMix:');
    expect(message).toContain('SPINNING_BACKFIST');
  });

  it('rejects a punchMix with a missing punch type', () => {
    const message = parseError(
      sampleWith((library) => {
        delete library.fighters[1].punchMix.OVERHAND;
      }),
    );
    expect(message).toContain('fighters[1].punchMix.OVERHAND:');
  });

  it('rejects an unknown stance and archetype', () => {
    const message = parseError(
      sampleWith((library) => {
        library.fighters[0].stance = 'switch';
        library.fighters[0].archetype = 'brawler';
      }),
    );
    expect(message).toContain('fighters[0].stance:');
    expect(message).toContain('fighters[0].archetype:');
  });
});
