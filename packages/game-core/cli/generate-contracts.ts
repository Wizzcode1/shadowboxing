import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { serializeFighterLibraryJsonSchema } from '../src/index';
import { FIGHTERS_CONTRACT_PATH } from './contract-path';

await mkdir(dirname(FIGHTERS_CONTRACT_PATH), { recursive: true });
await writeFile(FIGHTERS_CONTRACT_PATH, serializeFighterLibraryJsonSchema(), 'utf8');
console.log(`Written ${FIGHTERS_CONTRACT_PATH}`);
