import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { run } from '../src/engine/run.js';

test('HTTP playground serves the dashboard and replays both repairs', { timeout: 15000 }, async (context) => {
  const external = process.env.DRIFTWATCH_SMOKE_URL;
  let base = external;
  if (!base) {
    const server = spawn(process.execPath, ['src/playground/server.js'], {
      env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
    });
    context.after(async () => {
      if (server.exitCode === null && server.signalCode === null) {
        const closed = once(server, 'close');
        server.kill();
        await closed;
      }
    });
    const [message] = await once(server.stdout, 'data');
    const port = /port (\d+)/u.exec(String(message))?.[1];
    assert.ok(Number(port) > 0, String(message));
    base = 'http://127.0.0.1:' + port;
  }
  for (const path of ['/', '/api/health', '/app.js', '/styles.css']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    await response.text();
  }

  async function post(command, kind, mutationId) {
    const response = await fetch(base + '/api/' + command, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, mutationId }),
    });
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.deepEqual(report, await run({ command, kind, mutationId }));
    return report;
  }

  for (const [kind, mutation, mode, repairedStatus] of [
    ['api', 'api-v2', 'schema', 'verified-repair'],
    ['dom', 'ui-redesign', 'static-dom', 'drift'],
  ]) {
    assert.equal((await post('check', kind, 'healthy')).status, 'clean');
    const broken = await post('check', kind, mutation);
    assert.equal(broken.status, 'drift');
    assert.equal(broken.verification.mutation.result, 'fail');
    const healed = await post('heal', kind, mutation);
    assert.equal(healed.status, repairedStatus);
    assert.equal(healed.verification.mode, mode);
    assert.equal(healed.verification.repair.result, 'pass');
    assert.ok(healed.patch.diff.startsWith('--- a/fixtures/'));
    assert.equal((await post('check', kind, 'healthy')).status, 'clean');
  }
  const invalid = await fetch(base + '/api/check', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'dom', mutationId: 'unknown' }),
  });
  assert.equal(invalid.status, 400);
  await invalid.text();
});

test('CLI emits CI-friendly exit codes and the same reports as the engine', async () => {
  for (const [command, kind, mutationId, expectedExit] of [
    ['check', 'api', 'healthy', 0], ['check', 'dom', 'healthy', 0],
    ['check', 'api', 'api-v2', 1], ['check', 'dom', 'ui-redesign', 1],
    ['heal', 'api', 'api-v2', 0], ['heal', 'dom', 'ui-redesign', 1],
    ['check', 'dom', 'unknown', 2],
  ]) {
    const processResult = spawnSync(process.execPath, ['src/cli/driftwatch.js', command, kind, mutationId], { encoding: 'utf8' });
    assert.equal(processResult.status, expectedExit, processResult.stderr);
    if (expectedExit !== 2) assert.deepEqual(JSON.parse(processResult.stdout), await run({ command, kind, mutationId }));
  }
});
