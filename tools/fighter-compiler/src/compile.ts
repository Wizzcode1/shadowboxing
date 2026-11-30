import {
  parseFighterLibrary,
  type FighterLibrary,
  type FighterProfile,
} from '@shadowboxing/game-core';
import { resolveAliases, type AliasMap } from './aliases';
import { resolveCompilerConfig, type CompilerConfigOverrides } from './config';
import { parseCsv } from './csv';
import {
  classifyArchetype,
  computeParams,
  computePunchMix,
  computeTargets,
  skipReason,
  toStance,
  type SkippedFighter,
} from './model';
import { readFighterRows, type FighterRow } from './rows';
import { roundShare } from './stats';

export interface CompileResult {
  library: FighterLibrary;
  skipped: SkippedFighter[];
}

export class EmptyLibraryError extends Error {
  readonly skipped: readonly SkippedFighter[];

  constructor(skipped: readonly SkippedFighter[]) {
    super('No fighters left after filtering; the library must have at least one fighter.');
    this.name = 'EmptyLibraryError';
    this.skipped = skipped;
  }
}

function roundRecord<K extends string>(record: Record<K, number>): Record<K, number> {
  return Object.fromEntries(
    Object.entries<number>(record).map(([key, value]) => [key, roundShare(value)]),
  ) as Record<K, number>;
}

/**
 * Compiles the raw statistics CSV into a validated sbx-fighters library.
 * Output depends only on the input content, not on row order.
 */
export function compileFighters(
  csvText: string,
  aliases: AliasMap,
  overrides?: CompilerConfigOverrides,
): CompileResult {
  const config = resolveCompilerConfig(overrides);
  const rows = readFighterRows(parseCsv(csvText));
  const resolvedAliases = resolveAliases(aliases);

  const kept: FighterRow[] = [];
  const skipped: SkippedFighter[] = [];
  for (const row of rows) {
    const reason = skipReason(row, resolvedAliases.has(row.sourceId), config);
    if (reason) {
      skipped.push({ sourceId: row.sourceId, name: row.name, ...reason });
    } else {
      kept.push(row);
    }
  }
  if (kept.length === 0) {
    throw new EmptyLibraryError(skipped);
  }

  const params = computeParams(kept, config);
  const fighters: FighterProfile[] = kept.map((row, i) => {
    const fighterParams = params[i]!;
    const archetype = classifyArchetype(fighterParams, config);
    const alias = resolvedAliases.get(row.sourceId)!;
    return {
      id: alias.id,
      name: alias.name,
      stance: toStance(row, config),
      archetype,
      params: roundRecord(fighterParams),
      targets: roundRecord(computeTargets(row)),
      punchMix: roundRecord(computePunchMix(archetype, fighterParams, config)),
    };
  });
  fighters.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  skipped.sort((a, b) => (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0));
  return { library: parseFighterLibrary({ format: 'sbx-fighters', v: 1, fighters }), skipped };
}
