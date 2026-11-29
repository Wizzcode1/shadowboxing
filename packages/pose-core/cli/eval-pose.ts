import { runEvalCli } from './eval';

process.exitCode = await runEvalCli(process.argv.slice(2), console);
