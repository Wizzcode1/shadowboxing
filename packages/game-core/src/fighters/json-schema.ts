import { z } from 'zod';
import { fighterLibrarySchema } from './schema';

/** JSON Schema (draft 2020-12) of the sbx-fighters v1 library, as committed in `contracts/`. */
export function buildFighterLibraryJsonSchema(): Record<string, unknown> {
  // io: 'input' keeps objects open like sbx-pose; punchMix stays closed (strict object).
  return z.toJSONSchema(fighterLibrarySchema, { target: 'draft-2020-12', io: 'input' });
}

export function serializeFighterLibraryJsonSchema(): string {
  return JSON.stringify(buildFighterLibraryJsonSchema(), null, 2) + '\n';
}
