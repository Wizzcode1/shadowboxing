import { fileURLToPath } from 'node:url';

export const FIGHTERS_CONTRACT_PATH = fileURLToPath(
  new URL('../../../contracts/fighters.v1.schema.json', import.meta.url),
);
