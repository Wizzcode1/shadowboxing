import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzip, isGzip, parseRecording, summarizeRecording } from '@shadowboxing/pose-recording';
import {
  DEFAULT_DETECTOR_NAME,
  DETECTABLE_LABELS,
  DetectorUnavailableError,
  createDetector,
  evaluate,
  isNeutralScenario,
  listDetectors,
  mergeEvaluations,
  registerDetector,
  runDetector,
  resolveEvalConfig,
  type EvalConfig,
  type EvaluationResult,
  type LabelMetrics,
} from '../src/index';
import { fakeDetectorFactory } from '../src/testing/fake-detector';

export const CONFIG_PATH = fileURLToPath(
  new URL('../../../pose-eval.config.json', import.meta.url),
);
export const DEFAULT_DIR = 'testdata/pose';
export const DEFAULT_DETECTOR = DEFAULT_DETECTOR_NAME;
export const DEFAULT_JSON_PATH = 'pose-eval.result.json';

const RECORDING_SUFFIXES = ['.pose.jsonl', '.pose.jsonl.gz'];

const USAGE =
  'Usage: pnpm eval:pose [--dir <path>] [--detector <name>] [--json] [--out <file>]\n' +
  `  --dir       recordings directory, searched recursively (default: ${DEFAULT_DIR})\n` +
  `  --detector  registered detector name (default: ${DEFAULT_DETECTOR})\n` +
  `  --json      also write the result to ${DEFAULT_JSON_PATH}\n` +
  '  --out       JSON result path (implies --json)';

export interface EvalOutput {
  log(message: string): void;
  error(message: string): void;
}

interface FileReport {
  file: string;
  scenario: string;
  neutral: boolean;
  frames: number;
  eventCount: number;
  result: EvaluationResult;
}

/** Recording the detector could not run on (e.g. failed calibration). */
interface SkippedFile {
  file: string;
  reason: string;
}

async function findRecordingFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && RECORDING_SUFFIXES.some((suffix) => e.name.endsWith(suffix)))
    .map((e) => resolve(e.parentPath, e.name))
    .sort();
}

async function loadConfig(): Promise<EvalConfig> {
  return resolveEvalConfig(JSON.parse(await readFile(CONFIG_PATH, 'utf8')));
}

async function evaluateFile(
  path: string,
  dir: string,
  detectorName: string,
  config: EvalConfig,
): Promise<FileReport> {
  const bytes = new Uint8Array(await readFile(path));
  const recording = parseRecording(
    isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes),
  );
  const detector = createDetector(detectorName, {
    header: recording.header,
    frames: recording.frames,
  });
  const events = runDetector(detector, recording.frames);

  const relativePath = relative(dir, path);
  const scenario = recording.header.scenario ?? relativePath.split(sep)[0] ?? basename(path);
  const neutral = isNeutralScenario(scenario);
  const result = evaluate(events, recording.cues, recording.marks, {
    ...config.matching,
    durationMs: summarizeRecording(recording).durationMs,
    neutral,
  });
  return {
    file: relativePath,
    scenario,
    neutral,
    frames: recording.frames.length,
    eventCount: events.length,
    result,
  };
}

const ratio = (value: number | null) => (value === null ? '-' : value.toFixed(2));
const ms = (value: number | null) => (value === null ? '-' : String(Math.round(value)));

function formatTable(rows: string[][]): string {
  const widths = rows[0]!.map((_, col) => Math.max(...rows.map((row) => row[col]!.length)));
  return rows
    .map((row) =>
      row
        .map((cell, col) => (col === 0 ? cell.padEnd(widths[col]!) : cell.padStart(widths[col]!)))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

function metricsCells(m: LabelMetrics): string[] {
  return [String(m.tp), String(m.fp), String(m.fn), ratio(m.precision), ratio(m.recall)];
}

function formatFileTable(reports: readonly FileReport[]): string {
  const header = [
    'file',
    'scenario',
    'frames',
    'events',
    'TP',
    'FP',
    'FN',
    'prec',
    'rec',
    'med ms',
    'p90 ms',
    'FA/min',
  ];
  const rows = reports.map(({ file, scenario, frames, eventCount, result }) => [
    file,
    scenario,
    String(frames),
    String(eventCount),
    ...metricsCells(result.total),
    ms(result.latency.medianMs),
    ms(result.latency.p90Ms),
    result.falseAlarmsPerMinute === null ? '-' : result.falseAlarmsPerMinute.toFixed(2),
  ]);
  return formatTable([header, ...rows]);
}

function formatLabelTable(overall: EvaluationResult): string {
  const rows = [
    ['label', 'TP', 'FP', 'FN', 'prec', 'rec'],
    ...DETECTABLE_LABELS.map((label) => [label, ...metricsCells(overall.perLabel[label])]),
    ['TOTAL', ...metricsCells(overall.total)],
  ];
  return formatTable(rows);
}

interface TargetCheck {
  name: string;
  actual: number | null;
  target: number;
  met: boolean | null;
}

function checkTargets(
  overall: EvaluationResult,
  neutral: EvaluationResult | null,
  config: EvalConfig,
): TargetCheck[] {
  const { targets } = config;
  const check = (name: string, actual: number | null, target: number, higherIsBetter: boolean) => ({
    name,
    actual,
    target,
    met: actual === null ? null : higherIsBetter ? actual >= target : actual <= target,
  });
  return [
    check('recall', overall.total.recall, targets.recall, true),
    check('precision', overall.total.precision, targets.precision, true),
    check(
      'neutral false alarms/min',
      neutral?.falseAlarmsPerMinute ?? null,
      targets.maxNeutralFalseAlarmsPerMinute,
      false,
    ),
  ];
}

function formatTargets(checks: readonly TargetCheck[]): string {
  const rows = checks.map(({ name, actual, target, met }) => [
    name,
    ratio(actual),
    `${name.includes('false') ? '<=' : '>='} ${target}`,
    met === null ? 'n/a' : met ? 'met' : 'NOT MET',
  ]);
  return formatTable([['target (informational)', 'actual', 'goal', 'status'], ...rows]);
}

function formatLatency(overall: EvaluationResult): string {
  const { count, medianMs, p90Ms } = overall.latency;
  return `cue -> event latency: n=${count}, median=${ms(medianMs)} ms, p90=${ms(p90Ms)} ms`;
}

/** Runs the evaluation CLI. Returns the process exit code. */
export async function runEvalCli(argv: readonly string[], output: EvalOutput): Promise<number> {
  let values;
  try {
    ({ values } = parseArgs({
      args: [...argv],
      options: {
        dir: { type: 'string', default: DEFAULT_DIR },
        detector: { type: 'string', default: DEFAULT_DETECTOR },
        json: { type: 'boolean', default: false },
        out: { type: 'string' },
      },
      strict: true,
    }));
  } catch (error) {
    output.error(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
    return 2;
  }

  if (!listDetectors().includes('fake')) {
    registerDetector('fake', fakeDetectorFactory);
  }

  const dir = resolve(values.dir);
  const detectorName = values.detector;
  if (!listDetectors().includes(detectorName)) {
    output.error(
      `Unknown detector "${detectorName}". Registered detectors: ${listDetectors().join(', ')}`,
    );
    return 2;
  }

  let config: EvalConfig;
  let files: string[];
  try {
    config = await loadConfig();
    files = await findRecordingFiles(dir);
  } catch (error) {
    output.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (files.length === 0) {
    output.error(`No *.pose.jsonl[.gz] recordings found in ${dir}`);
    return 2;
  }

  const reports: FileReport[] = [];
  const skipped: SkippedFile[] = [];
  let failed = 0;
  for (const path of files) {
    try {
      reports.push(await evaluateFile(path, dir, detectorName, config));
    } catch (error) {
      const file = relative(dir, path);
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof DetectorUnavailableError) {
        skipped.push({ file, reason: message });
        output.log(`SKIP ${file}\n  ${message}`);
      } else {
        failed += 1;
        output.error(`FAIL ${file}\n  ${message}`);
      }
    }
  }
  if (reports.length === 0) {
    output.error('No recording could be evaluated.');
    return 1;
  }

  const overall = mergeEvaluations(reports.map((r) => r.result));
  const neutralReports = reports.filter((r) => r.neutral);
  const neutral =
    neutralReports.length > 0 ? mergeEvaluations(neutralReports.map((r) => r.result)) : null;
  const checks = checkTargets(overall, neutral, config);

  output.log(
    `Detector: ${detectorName}, recordings: ${reports.length}, skipped: ${skipped.length}, dir: ${dir}\n`,
  );
  output.log(formatFileTable(reports));
  output.log(`\n${formatLabelTable(overall)}`);
  output.log(`\n${formatLatency(overall)}`);
  output.log(`\n${formatTargets(checks)}`);

  if (values.json || values.out !== undefined) {
    const jsonPath = resolve(values.out ?? DEFAULT_JSON_PATH);
    const json = {
      detector: detectorName,
      dir,
      config,
      files: reports,
      skipped,
      summary: { overall, neutral, targets: checks },
    };
    await writeFile(jsonPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    output.log(`\nResult written to ${jsonPath}`);
  }

  return failed > 0 ? 1 : 0;
}
