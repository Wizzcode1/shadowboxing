// Downloads the MediaPipe Pose Landmarker models served locally by the app (no CDN at runtime).
// Usage: pnpm models:fetch [--force]
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Download links from the model table of the official Pose Landmarker guide:
// https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker#models
const MODELS = {
  'pose_landmarker_lite.task':
    'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite/resolve/main/pose_landmarker_lite.task',
  'pose_landmarker_full.task':
    'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task',
};

const TARGET_DIR = fileURLToPath(new URL('../public/models/', import.meta.url));
// `.task` bundles are ZIP archives (with leading padding, so only the end record is reliable).
const ZIP_END_RECORD = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ZIP_END_RECORD_MAX_SIZE = 22 + 0xffff;

const force = process.argv.includes('--force');

async function exists(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

async function download(name, url) {
  const target = join(TARGET_DIR, name);
  if (!force && (await exists(target))) {
    console.log(`skip  ${name} (already downloaded, use --force to refresh)`);
    return;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${name}: HTTP ${response.status} ${response.statusText} (${url})`);
  }
  const data = Buffer.from(await response.arrayBuffer());
  if (!data.subarray(-ZIP_END_RECORD_MAX_SIZE).includes(ZIP_END_RECORD)) {
    throw new Error(`${name}: downloaded file is not a MediaPipe task bundle (${url})`);
  }

  const partial = `${target}.part`;
  await writeFile(partial, data);
  await rename(partial, target);
  console.log(`saved ${name} (${(data.length / 1024 / 1024).toFixed(1)} MB)`);
}

await mkdir(TARGET_DIR, { recursive: true });
for (const [name, url] of Object.entries(MODELS)) {
  await download(name, url);
}
