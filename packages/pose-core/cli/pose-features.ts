import { runFeaturesCli } from './features';

process.exitCode = await runFeaturesCli(process.argv.slice(2), console);
