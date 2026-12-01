import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { run } from '../src/engine/run.js';

test('HTTP playground serves the dashboard and replays both repairs', { timeout: 30000 }, async (context) => {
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
    const port = /(?:port |:)(\d+)/u.exec(String(message))?.[1];
    assert.ok(Number(port) > 0, String(message));
    base = 'http://127.0.0.1:' + port;
  }
  for (const path of ['/', '/api/health', '/app.js', '/styles.css']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/u);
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
  await context.test('dashboard renders script-looking findings and patch as literal text', {
    skip: process.env.DRIFTWATCH_TEST_BROWSER !== '1',
  }, async () => {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ channel: 'chromium' });
    try {
      const page = await browser.newPage();
      const marker = '<script data-test-marker>/* fixture text */</script>';
      await page.route('**/api/heal', (route) => route.fulfill({ json: {
        status: 'drift',
        verification: {
          mode: 'static-dom', replayCommand: 'local fixture',
          control: { result: 'pass' }, mutation: { result: 'fail' }, repair: { result: 'pass' },
        },
        findings: [{ severity: 'breaking', code: 'missing', location: marker, expected: '', observed: marker }],
        patch: { diff: marker },
      } }));
      await page.goto(base);
      await page.getByRole('button', { name: 'Heal & Verify' }).click();
      await page.locator('#patch-box').waitFor();
      assert.equal(await page.locator('#patch').textContent(), marker);
      assert.match(await page.locator('#findings').textContent(), /<script data-test-marker>/u);
      assert.equal(await page.locator('[data-test-marker]').count(), 0);
    } finally {
      await browser.close();
    }
  });
  for (const [body, expected] of [
    ['{"kind":', 400],
    [JSON.stringify({ kind: 'dom', mutationId: 'ui-redesign', html: '<script>/* inert fixture marker */</script>' }), 400],
    [JSON.stringify({ kind: 'api', mutationId: 'x'.repeat(3000) }), 413],
  ]) {
    const response = await fetch(base + '/api/check', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    });
    assert.equal(response.status, expected);
    assert.match(response.headers.get('content-type'), /^application\/json/u);
    assert.doesNotMatch(await response.text(), /fixture marker/u);
  }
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
