import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  formatSummary,
  gunzip,
  isGzip,
  parseRecording,
  summarizeRecording,
  type Recording,
} from '../src/index';

export const CONTRACT_PATH = fileURLToPath(
  new URL('../../../contracts/pose-recording.v1.schema.json', import.meta.url),
);

/** Reads a `.pose.jsonl` or gzip-compressed `.pose.jsonl.gz` file (detected by magic bytes). */
export async function readRecordingFile(path: string): Promise<Recording> {
  const bytes = new Uint8Array(await readFile(path));
  const text = isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes);
  return parseRecording(text);
}

export interface ValidationOutput {
  log(message: string): void;
  error(message: string): void;
}

/** Validates every file and prints a summary per file. Returns the process exit code. */
export async function validateFiles(
  paths: readonly string[],
  output: ValidationOutput,
): Promise<number> {
  if (paths.length === 0) {
    output.error('Usage: pnpm pose:validate <file.pose.jsonl[.gz]> [...more files]');
    return 2;
  }

  let failed = 0;
  for (const path of paths) {
    try {
      const summary = summarizeRecording(await readRecordingFile(path));
      output.log(`OK ${path}\n${formatSummary(summary).replace(/^/gm, '  ')}`);
    } catch (error) {
      failed += 1;
      output.error(`FAIL ${path}\n  ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return failed > 0 ? 1 : 0;
}
