import { runCompileCli } from './compile';

process.exitCode = await runCompileCli(process.argv.slice(2), console);
