import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { buildFighterLibraryJsonSchema, serializeFighterLibraryJsonSchema } from '../src/index';
import { FIGHTERS_CONTRACT_PATH } from './contract-path';

describe('contracts/fighters.v1.schema.json', () => {
  it('matches the schema generated from Zod (run `pnpm contracts:generate`)', async () => {
    const committed = (await readFile(FIGHTERS_CONTRACT_PATH, 'utf8')).replace(/\r\n/g, '\n');
    expect(committed).toBe(serializeFighterLibraryJsonSchema());
  });

  it('keeps punchMix closed and requires every punch type', () => {
    const schema = buildFighterLibraryJsonSchema() as {
      properties: { fighters: { items: { properties: { punchMix: Record<string, unknown> } } } };
    };
    const punchMix = schema.properties.fighters.items.properties.punchMix;
    expect(punchMix['additionalProperties']).toBe(false);
    expect(punchMix['required']).toHaveLength(7);
  });
});
