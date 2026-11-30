import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseFighterLibrary } from '../src/index';

const LIBRARY_PATH = fileURLToPath(
  new URL('../../../data/fighters/fighters.v1.json', import.meta.url),
);

describe('data/fighters/fighters.v1.json', () => {
  // The library is produced in step 2.3; until then there is nothing to validate.
  it.skipIf(!existsSync(LIBRARY_PATH))('is a valid sbx-fighters v1 library', () => {
    const library = parseFighterLibrary(JSON.parse(readFileSync(LIBRARY_PATH, 'utf8')));
    expect(library.fighters.length).toBeGreaterThan(0);
  });
});
