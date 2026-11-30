import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  gunzip,
  isGzip,
  parseRecording,
  summarizeRecording,
  type Recording,
} from '@shadowboxing/pose-recording';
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
  type MetricTargets,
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
  '  --out       JSON result path (implies --json)\n' +
  'Exits with a non-zero code when a metric target of pose-eval.config.json is not met.';

export interface EvalOutput {
  log(message: string): void;
  error(message: string): void;
}

/** Tuning recordings are used to choose thresholds; the metric targets apply to the control set. */
export type RecordingSet = 'tuning' | 'control';

export interface FileReport {
  file: string;
  scenario: string;
  set: RecordingSet;
  neutral: boolean;
  frames: number;
  eventCount: number;
  result: EvaluationResult;
}

/** Recording left out of the metrics, with the reason. */
export interface ExcludedFile {
  file: string;
  reason: string;
}

export interface TargetCheck {
  name: string;
  actual: number | null;
  goal: string;
  /** `null` when there is nothing to measure the target on. */
  met: boolean | null;
}

export interface EvalSummary {
  overall: EvaluationResult;
  tuning: EvaluationResult | null;
  control: EvaluationResult | null;
  /** All `neutral_*` recordings, from both sets. */
  neutral: EvaluationResult | null;
  targets: TargetCheck[];
}

export interface EvalRun {
  reports: FileReport[];
  /** Recordings the detector could not run on (e.g. failed calibration). */
  skipped: ExcludedFile[];
  /** Recordings that could not be read or evaluated at all. */
  failed: ExcludedFile[];
  /** `null` when no recording could be evaluated. */
  summary: EvalSummary | null;
}

async function findRecordingFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && RECORDING_SUFFIXES.some((suffix) => e.name.endsWith(suffix)))
    .map((e) => resolve(e.parentPath, e.name))
    .sort();
}

export async function loadEvalConfig(): Promise<EvalConfig> {
  return resolveEvalConfig(JSON.parse(await readFile(CONFIG_PATH, 'utf8')));
}

async function loadRecording(path: string): Promise<Recording> {
  const bytes = new Uint8Array(await readFile(path));
  return parseRecording(isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes));
}

function evaluateRecording(
  recording: Recording,
  neutral: boolean,
  detectorName: string,
  config: EvalConfig,
): Pick<FileReport, 'frames' | 'eventCount' | 'result'> {
  const detector = createDetector(detectorName, {
    header: recording.header,
    frames: recording.frames,
  });
  const events = runDetector(detector, recording.frames);
  const result = evaluate(events, recording.cues, recording.marks, {
    ...config.matching,
    durationMs: summarizeRecording(recording).durationMs,
    neutral,
  });
  return { frames: recording.frames.length, eventCount: events.length, result };
}

const mergeOrNull = (reports: readonly FileReport[]): EvaluationResult | null =>
  reports.length > 0 ? mergeEvaluations(reports.map((r) => r.result)) : null;

function checkTargets(
  control: EvaluationResult | null,
  neutral: EvaluationResult | null,
  targets: MetricTargets,
): TargetCheck[] {
  const atLeast = (name: string, actual: number | null, target: number): TargetCheck => ({
    name,
    actual,
    goal: `>= ${target}`,
    met: actual === null ? null : actual >= target,
  });
  const neutralRate = neutral?.falseAlarmsPerMinute ?? null;
  return [
    atLeast('control recall', control?.total.recall ?? null, targets.recall),
    atLeast('control precision', control?.total.precision ?? null, targets.precision),
    {
      name: 'neutral false alarms/min',
      actual: neutralRate,
      goal: `<= ${targets.maxNeutralFalseAlarmsPerMinute}`,
      met: neutralRate === null ? null : neutralRate <= targets.maxNeutralFalseAlarmsPerMinute,
    },
  ];
}

/**
 * Runs a detector over every recording under `dir` and evaluates it against the labels. The first
 * recordings of the scenarios listed in `config.tuningSet` form the tuning set, the rest the
 * control set; the metric targets are checked on the control set and on `neutral_*` scenarios.
 */
export async function evaluateRecordings(
  dir: string,
  detectorName: string,
  config: EvalConfig,
): Promise<EvalRun> {
  const reports: FileReport[] = [];
  const skipped: ExcludedFile[] = [];
  const failed: ExcludedFile[] = [];
  const recordingsPerScenario = new Map<string, number>();

  for (const path of await findRecordingFiles(dir)) {
    const file = relative(dir, path);
    try {
      const recording = await loadRecording(path);
      const scenario = recording.header.scenario ?? file.split(sep)[0] ?? basename(path);
      const index = recordingsPerScenario.get(scenario) ?? 0;
      recordingsPerScenario.set(scenario, index + 1);
      const set: RecordingSet = index < (config.tuningSet[scenario] ?? 0) ? 'tuning' : 'control';
      const neutral = isNeutralScenario(scenario);
      reports.push({
        file,
        scenario,
        set,
        neutral,
        ...evaluateRecording(recording, neutral, detectorName, config),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      (error instanceof DetectorUnavailableError ? skipped : failed).push({ file, reason });
    }
  }
  if (reports.length === 0) {
    return { reports, skipped, failed, summary: null };
  }

  const control = mergeOrNull(reports.filter((r) => r.set === 'control'));
  const neutral = mergeOrNull(reports.filter((r) => r.neutral));
  return {
    reports,
    skipped,
    failed,
    summary: {
      overall: mergeEvaluations(reports.map((r) => r.result)),
      tuning: mergeOrNull(reports.filter((r) => r.set === 'tuning')),
      control,
      neutral,
      targets: checkTargets(control, neutral, config.targets),
    },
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
    'set',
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
  const rows = reports.map(({ file, scenario, set, frames, eventCount, result }) => [
    file,
    scenario,
    set,
    String(frames),
    String(eventCount),
    ...metricsCells(result.total),
    ms(result.latency.medianMs),
    ms(result.latency.p90Ms),
    result.falseAlarmsPerMinute === null ? '-' : result.falseAlarmsPerMinute.toFixed(2),
  ]);
  return formatTable([header, ...rows]);
}

function formatSet(title: string, result: EvaluationResult | null): string {
  if (!result) {
    return `${title}: no recordings`;
  }
  const rows = [
    ['label', 'TP', 'FP', 'FN', 'prec', 'rec'],
    ...DETECTABLE_LABELS.map((label) => [label, ...metricsCells(result.perLabel[label])]),
    ['TOTAL', ...metricsCells(result.total)],
  ];
  const { count, medianMs, p90Ms } = result.latency;
  return (
    `${title}\n${formatTable(rows)}\n` +
    `cue -> event latency: n=${count}, median=${ms(medianMs)} ms, p90=${ms(p90Ms)} ms`
  );
}

function formatTargets(checks: readonly TargetCheck[]): string {
  const rows = checks.map(({ name, actual, goal, met }) => [
    name,
    ratio(actual),
    goal,
    met === null ? 'n/a' : met ? 'met' : 'NOT MET',
  ]);
  return formatTable([['target', 'actual', 'goal', 'status'], ...rows]);
}

/**
 * Runs the evaluation CLI. Returns the process exit code: 0 on success, 1 when a recording fails
 * or a metric target is not met, 2 for usage errors.
 */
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
  let run: EvalRun;
  try {
    config = await loadEvalConfig();
    run = await evaluateRecordings(dir, detectorName, config);
  } catch (error) {
    output.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  const { reports, skipped, failed, summary } = run;
  if (reports.length + skipped.length + failed.length === 0) {
    output.error(`No *.pose.jsonl[.gz] recordings found in ${dir}`);
    return 2;
  }

  for (const { file, reason } of skipped) {
    output.log(`SKIP ${file}\n  ${reason}`);
  }
  for (const { file, reason } of failed) {
    output.error(`FAIL ${file}\n  ${reason}`);
  }
  if (!summary) {
    output.error('No recording could be evaluated.');
    return 1;
  }

  output.log(
    `Detector: ${detectorName}, recordings: ${reports.length}, skipped: ${skipped.length}, dir: ${dir}\n`,
  );
  output.log(formatFileTable(reports));
  output.log(`\n${formatSet('Tuning set', summary.tuning)}`);
  output.log(`\n${formatSet('Control set', summary.control)}`);
  output.log(`\n${formatTargets(summary.targets)}`);

  if (values.json || values.out !== undefined) {
    const jsonPath = resolve(values.out ?? DEFAULT_JSON_PATH);
    const json = { detector: detectorName, dir, config, files: reports, skipped, summary };
    await writeFile(jsonPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    output.log(`\nResult written to ${jsonPath}`);
  }

  const unmet = summary.targets.filter((check) => check.met === false);
  if (unmet.length > 0) {
    output.error(`\nTargets not met: ${unmet.map((check) => check.name).join(', ')}`);
  }
  return failed.length > 0 || unmet.length > 0 ? 1 : 0;
}
