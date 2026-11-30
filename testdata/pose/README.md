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

Runs a registered detector over every `*.pose.jsonl[.gz]` under `--dir` and prints per-file and per-label TP/FP/FN, precision, recall, `cue → event` latency (median, p90) and false alarms per minute. Matching windows and target values come from `pose-eval.config.json` (targets are informational only for now). Scenarios named `neutral_*` / `neutral-*` (header `scenario` or top-level directory) count every detected dodge as a false alarm. `--json` writes `pose-eval.result.json` (or `--out <file>`).

Detectors:

- `default` (used without `--detector`) — the dodge detector. It calibrates from the stand-still at the start of each recording (0.5–3.0 s); a recording that cannot be calibrated is reported as `SKIP <file>` with the reason, listed under `skipped` in the JSON result and left out of the metrics.
- `fake` — emits one `DODGE_LEFT` on the last frame and exists only to exercise the tooling.
