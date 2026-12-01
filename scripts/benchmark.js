import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { run } from '../src/engine/run.js';

async function cycle() {
  for (const [kind, mutationId, repairStatus] of [
    ['api', 'api-v2', 'verified-repair'],
    ['dom', 'ui-redesign', 'drift'],
  ]) {
    const broken = await run({ command: 'check', kind, mutationId });
    assert.equal(broken.status, 'drift');
    assert.equal(broken.verification.mutation.result, 'fail');
    const healed = await run({ command: 'heal', kind, mutationId });
    assert.equal(healed.status, repairStatus);
    assert.equal(healed.verification.repair.result, 'pass');
  }
}

for (let warmup = 0; warmup < 5; warmup += 1) await cycle();
const durations = [];
for (let sample = 0; sample < 50; sample += 1) {
  const start = performance.now();
  await cycle();
  durations.push(performance.now() - start);
}
durations.sort((left, right) => left - right);
const p95 = durations[Math.ceil(durations.length * 0.95) - 1];
const peakMB = process.resourceUsage().maxRSS * 1024 / 1_000_000;
console.log('50 measured cycles (200 engine calls), 5 warmup cycles');
console.log('p95 cycle latency: ' + p95.toFixed(2) + ' ms (target <50 ms)');
console.log('Peak RSS: ' + peakMB.toFixed(2) + ' MB (target <150 MB)');
assert.ok(p95 < 50, 'Latency budget exceeded');
assert.ok(peakMB < 150, 'Peak RSS budget exceeded');
