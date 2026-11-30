import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DETECTOR, evaluateRecordings, loadEvalConfig, type EvalRun } from '../cli/eval';

const TESTDATA_DIR = fileURLToPath(new URL('../../../testdata/pose', import.meta.url));

/** Directories starting with `_` hold synthetic files, not recorded fixtures. */
const isRecorded = ({ file }: { file: string }) => !file.startsWith('_');

const run: EvalRun = existsSync(TESTDATA_DIR)
  ? await evaluateRecordings(TESTDATA_DIR, DEFAULT_DETECTOR, await loadEvalConfig())
  : { reports: [], skipped: [], failed: [], summary: null };
const excluded = [...run.skipped, ...run.failed].filter(isRecorded);
const hasRecordedFixtures = excluded.length + run.reports.filter(isRecorded).length > 0;

/**
 * Metric gate (docs/mvp1-spec.md §7): the default detector must keep the targets of
 * pose-eval.config.json on the recorded fixtures. Thresholds are tuned on the tuning set only.
 */
describe.skipIf(!hasRecordedFixtures)('default detector on the recorded fixtures', () => {
  it('can be evaluated on every recording', () => {
    expect(excluded).toEqual([]);
  });

  it('meets the metric targets on the control set and in neutral scenarios', () => {
    expect(run.summary, 'no recording could be evaluated').not.toBeNull();
    // A target that cannot be measured (`met: null`) counts as not met.
    expect(run.summary?.targets.filter((check) => check.met !== true)).toEqual([]);
  });
});
