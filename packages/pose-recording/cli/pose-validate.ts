import { validateFiles } from './validate';

process.exitCode = await validateFiles(process.argv.slice(2), console);
