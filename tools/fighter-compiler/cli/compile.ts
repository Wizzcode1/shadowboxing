import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ARCHETYPES } from '@shadowboxing/game-core';
import { parseAliases } from '../src/aliases';
import { compileFighters, EmptyLibraryError } from '../src/compile';
import type { SkippedFighter } from '../src/model';
import { serializeLibrary } from '../src/serialize';

export const DEFAULT_INPUT = 'data/raw/fighters.csv';
export const DEFAULT_ALIASES = 'tools/fighter-compiler/config/aliases.json';
export const DEFAULT_OUT = 'data/fighters/fighters.v1.json';

const USAGE =
  'Usage: pnpm fighters:compile [--input <fighters.csv>] [--aliases <aliases.json>] [--out <fighters.v1.json>]\n' +
  `  --input    raw statistics CSV (default: ${DEFAULT_INPUT})\n` +
  `  --aliases  sourceId -> alias map (default: ${DEFAULT_ALIASES})\n` +
  `  --out      compiled library (default: ${DEFAULT_OUT})`;

export interface CompileOutput {
  log(message: string): void;
  error(message: string): void;
}

function describeSkipped(skipped: readonly SkippedFighter[]): string[] {
  if (skipped.length === 0) {
    return ['Skipped: 0'];
  }
  return [
    `Skipped: ${skipped.length}`,
    ...skipped.map(({ sourceId, name, reason }) => `  - ${sourceId} (${name}): ${reason}`),
  ];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function readText(path: string, what: string): Promise<string> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read ${what} ${path}: ${errorMessage(error)}`, { cause: error });
  }
}

/** Runs the fighter compiler CLI. Returns the process exit code. */
export async function runCompileCli(
  argv: readonly string[],
  output: CompileOutput,
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      options: {
        input: { type: 'string', default: DEFAULT_INPUT },
        aliases: { type: 'string', default: DEFAULT_ALIASES },
        out: { type: 'string', default: DEFAULT_OUT },
      },
      allowPositionals: false,
      strict: true,
    });
  } catch (error) {
    output.error(`${errorMessage(error)}\n${USAGE}`);
    return 2;
  }
  const inputPath = resolve(parsed.values.input);
  const aliasesPath = resolve(parsed.values.aliases);
  const outPath = resolve(parsed.values.out);

  try {
    const csvText = await readText(inputPath, 'input');
    const aliasesText = await readText(aliasesPath, 'aliases');
    let aliasesJson: unknown;
    try {
      aliasesJson = JSON.parse(aliasesText);
    } catch (error) {
      throw new Error(`Invalid JSON in ${aliasesPath}: ${errorMessage(error)}`, { cause: error });
    }

    let result;
    try {
      result = compileFighters(csvText, parseAliases(aliasesJson));
    } catch (error) {
      if (error instanceof EmptyLibraryError) {
        output.error([error.message, ...describeSkipped(error.skipped)].join('\n'));
        return 1;
      }
      throw error;
    }

    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, serializeLibrary(result.library), 'utf8');

    const counts = ARCHETYPES.map(
      (archetype) =>
        `${archetype} ${result.library.fighters.filter((f) => f.archetype === archetype).length}`,
    );
    output.log(`Fighters: ${result.library.fighters.length}`);
    output.log(`Archetypes: ${counts.join(', ')}`);
    for (const line of describeSkipped(result.skipped)) {
      output.log(line);
    }
    output.log(`Written to ${outPath}`);
    return 0;
  } catch (error) {
    output.error(errorMessage(error));
    return 1;
  }
}
