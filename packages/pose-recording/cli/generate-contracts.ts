import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { serializeRecordingJsonSchema } from '../src/index';
import { CONTRACT_PATH } from './validate';

await mkdir(dirname(CONTRACT_PATH), { recursive: true });
await writeFile(CONTRACT_PATH, serializeRecordingJsonSchema(), 'utf8');
console.log(`Written ${CONTRACT_PATH}`);
