# testdata/pose

Landmark recordings in the `sbx-pose` v1 format (ADR-0007, schema: `contracts/pose-recording.v1.schema.json`).
No camera images are stored — only pose landmarks.

## Directory convention

```
testdata/pose/
├─ README.md                 this file
├─ _synthetic/               hand-made files for format/parser tests (not real movement)
│  └─ minimal.pose.jsonl
└─ <scenario>/               one directory per recorded scenario, kebab-case (e.g. dodge-left-basic)
   ├─ README.md              who/what/how: stance, distance, lighting, expected events, notes
   └─ *.pose.jsonl.gz        gzip-compressed recordings, 10–30 s each
```

- Directories starting with `_` contain synthetic data; real recordings go to `<scenario>/`.
- Real recordings are stored gzip-compressed (`.pose.jsonl.gz`); small synthetic files may stay uncompressed.
- Each scenario README describes the expected `cue`/`mark` labels (`DODGE_LEFT`, `DODGE_RIGHT`, `DUCK`, `NEUTRAL`; left/right from the user's perspective).

## Validation

```powershell
pnpm pose:validate testdata/pose/_synthetic/minimal.pose.jsonl
pnpm pose:validate (Get-ChildItem testdata/pose/<scenario>/*.pose.jsonl.gz).FullName
```

The validator prints frame count, duration, effective FPS, share of frames with a person and `cue`/`mark` counts per label, and exits with a non-zero code on any error.

## Detection evaluation

```powershell
pnpm eval:pose [--dir testdata/pose] [--detector <name>] [--json] [--out <file>]
pnpm eval:pose --dir testdata/pose/_synthetic --detector fake
```

Runs a registered detector over every `*.pose.jsonl[.gz]` under `--dir` and prints per-file and per-label TP/FP/FN, precision, recall, `cue → event` latency (median, p90) and false alarms per minute. Scenarios named `neutral_*` / `neutral-*` (header `scenario` or top-level directory) count every detected dodge as a false alarm. `--json` writes `pose-eval.result.json` (or `--out <file>`).

Matching windows, the metric targets and the tuning set come from `pose-eval.config.json`:

- `tuningSet` maps a scenario to the number of its first recordings (in file name order) that are used for tuning thresholds — by default the first `dodges_cued` and the first `neutral_idle` recording. Every other recording belongs to the control set. Metrics are printed for both sets separately.
- `targets` are enforced: recall and precision on the control set, false alarms per minute on all `neutral_*` recordings. The command exits with code 1 when a target is not met (a target without data is shown as `n/a` and does not fail the command).
- The same check runs in `pnpm test` (`packages/pose-core/test/fixtures.eval.test.ts`), where a recording that cannot be evaluated or a target without data also fails.

Results and parameters of the last tuning: `docs/tuning/1.4-results.md`.

Detectors:

- `default` (used without `--detector`) — the dodge detector. It calibrates from the stand-still of each recording: the last 2 s (4.0–6.0 s) of the recorder's hold-still segment, which follows the 3 s countdown. Frames up to the end of that window are not fed to the detector. A recording that cannot be calibrated is reported as `SKIP <file>` with the reason, listed under `skipped` in the JSON result and left out of the metrics.
- `fake` — emits one `DODGE_LEFT` on the last frame and exists only to exercise the tooling.
