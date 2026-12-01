import { run } from '../engine/run.js';

try {
  const [command, kind, ...args] = process.argv.slice(2);
  const mutations = args.filter((arg) => arg !== '--browser');
  if (mutations.some((arg) => arg.startsWith('-')) || mutations.length > 1 || args.filter((arg) => arg === '--browser').length > 1) {
    throw new Error('Usage: npm run cli -- <check|heal> <api|dom> [mutation] [--browser]');
  }
  const report = await run({ command, kind, mutationId: mutations[0], browser: args.includes('--browser') });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.status === 'clean' || report.status === 'verified-repair' ? 0
    : report.status === 'drift' ? 1 : 2;
} catch (error) {
  console.error('DriftWatch: ' + error.message);
  process.exitCode = 2;
}
