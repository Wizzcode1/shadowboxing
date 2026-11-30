import { z } from 'zod';
import { PUNCH_TYPES, type PunchType } from './punch';

export const FIGHTER_LIBRARY_FORMAT = 'sbx-fighters';
export const FIGHTER_LIBRARY_VERSION = 1;

export const STANCES = ['orthodox', 'southpaw'] as const;
export type Stance = (typeof STANCES)[number];

export const ARCHETYPES = ['power', 'volume', 'pressure', 'counter', 'technician'] as const;
export type Archetype = (typeof ARCHETYPES)[number];

export const FIGHTER_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Allowed deviation of `targets` and `punchMix` sums from 1 (values are rounded to 3 places). */
export const SHARE_SUM_TOLERANCE = 0.01;
// Absorbs floating-point error when summing values that hit the tolerance exactly.
const SUM_EPSILON = 1e-9;

const unit = z.number().min(0).max(1);

function sumsToOne(shares: Record<string, number>, ctx: z.RefinementCtx): void {
  const sum = Object.values(shares).reduce((total, value) => total + value, 0);
  if (Math.abs(sum - 1) > SHARE_SUM_TOLERANCE + SUM_EPSILON) {
    ctx.addIssue({
      code: 'custom',
      message: `shares must sum to 1 ± ${SHARE_SUM_TOLERANCE} (got ${Number(sum.toFixed(6))})`,
    });
  }
}

const fighterParamsSchema = z
  .object({
    tempo: unit,
    accuracy: unit,
    power: unit,
    defense: unit,
    aggression: unit,
  })
  .describe('Percentile ranks in the filtered population, each in [0, 1].');

const targetsSchema = z
  .object({
    head: unit,
    body: unit,
    legs: unit,
  })
  .superRefine(sumsToOne)
  .describe('Share of landed significant strikes per target; sums to 1 ± 0.01.');

const punchMixShape = Object.fromEntries(PUNCH_TYPES.map((type) => [type, unit])) as Record<
  PunchType,
  typeof unit
>;

const punchMixSchema = z
  .strictObject(punchMixShape)
  .superRefine(sumsToOne)
  .describe('Share of each punch type; every PunchType is required, sums to 1 ± 0.01.');

export const fighterProfileSchema = z
  .object({
    id: z.string().regex(FIGHTER_ID_PATTERN).describe('Slug of the alias, unique in the library.'),
    name: z.string().min(1).describe('Changed (alias) name; real names never appear here.'),
    stance: z.enum(STANCES),
    archetype: z.enum(ARCHETYPES),
    params: fighterParamsSchema,
    targets: targetsSchema,
    punchMix: punchMixSchema,
  })
  .meta({ title: 'fighter', description: 'Opponent profile compiled from fighter statistics.' });

export const fighterLibrarySchema = z
  .object({
    format: z.literal(FIGHTER_LIBRARY_FORMAT),
    v: z.literal(FIGHTER_LIBRARY_VERSION),
    fighters: z.array(fighterProfileSchema).min(1),
  })
  .superRefine((library, ctx) => {
    const seen = new Set<string>();
    library.fighters.forEach((fighter, index) => {
      if (seen.has(fighter.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `duplicate id "${fighter.id}"`,
          path: ['fighters', index, 'id'],
        });
      }
      seen.add(fighter.id);
    });
  })
  .meta({ title: 'sbx-fighters v1', description: 'Library of opponent profiles.' });

export type FighterProfile = z.infer<typeof fighterProfileSchema>;
export type FighterLibrary = z.infer<typeof fighterLibrarySchema>;
export type FighterParams = FighterProfile['params'];
export type FighterTargets = FighterProfile['targets'];
export type PunchMix = FighterProfile['punchMix'];
