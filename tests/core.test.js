import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { apiDiffer } from '../src/engine/apiDiffer.js';
import { domHealer } from '../src/engine/domHealer.js';
import { run } from '../src/engine/run.js';
import { fixtureText, replayPatch } from '../src/engine/patch.js';
import { validateContract } from '../src/engine/contracts.js';

const execute = (command, kind, mutationId) => run({ command, kind, mutationId });

test('the six planned failures reproduce against passing controls', async () => {
  for (const [mutation, expected, location] of [
    ['api-removed', 'required', '/user/email'],
    ['api-type', 'type', '/user/id'],
    ['api-added', 'additionalProperties', '/user/role'],
  ]) {
    const report = await execute('check', 'api', mutation);
    assert.equal(report.verification.control.result, 'pass');
    assert.equal(report.verification.mutation.result, 'fail');
    assert.equal(report.status, 'drift');
    assert.deepEqual(report.findings.map(({ code, location }) => [code, location]), [[expected, location]]);
  }

  for (const [mutation, expected, observed] of [
    ['ui-redesign', 'missing', { matchCount: 0, targetId: null }],
    ['ui-duplicate', 'ambiguous', { matchCount: 2, targetId: null }],
    ['ui-wrong-target', 'wrong-target', { matchCount: 1, targetId: 'remove' }],
  ]) {
    const report = await execute('check', 'dom', mutation);
    assert.equal(report.verification.control.result, 'pass');
    assert.equal(report.verification.mutation.result, 'fail');
    assert.deepEqual(report.findings.map(({ code, observed }) => [code, observed]), [[expected, observed]]);
    const healed = await execute('heal', 'dom', mutation);
    assert.equal(healed.status, 'drift');
    assert.equal(healed.verification.repair.result, 'pass');
  }
});

test('open API additions are distinguished from breaking changes', () => {
  const { findings, verification } = apiDiffer({
    baseline: { responseSchema: { type: 'object' }, response: { id: 1 } },
    response: { id: 1, extra: true },
  });
  assert.equal(findings[0].severity, 'non-breaking');
  assert.equal(verification.mutation.result, 'pass');
});

test('same-weight selectors leave repair unresolved', () => {
  const report = domHealer({
    baseline: {
      html: '<button role="button" data-target="save" name="save" id="save">Save</button>',
      locator: { by: 'role', value: 'Save' },
      targetId: 'save',
    },
    html: '<button role="button" data-target="save" name="save" id="save">Store</button>',
    heal: true,
    makePatch: () => assert.fail('Ambiguous repair must not produce a patch'),
  });
  assert.equal(report.verification.repair.result, 'skipped');
});

test('approved migration and static locator patches replay deterministically and apply with Git', async () => {
  for (const [kind, mutation, status] of [['api', 'api-v2', 'verified-repair'], ['dom', 'ui-redesign', 'drift']]) {
    const report = await execute('heal', kind, mutation);
    assert.equal(report.status, status);
    assert.equal(report.verification.repair.result, 'pass');
    assert.equal(JSON.stringify(report), JSON.stringify(await execute('heal', kind, mutation)));
    const { patch } = report;
    const base = fixtureText(patch.path);
    assert.ok(replayPatch(patch, base, patch.path));
    const git = spawnSync('git', ['apply', '--check', '-'], { input: patch.diff, encoding: 'utf-8' });
    assert.equal(git.status, 0, git.stderr);
    assert.throws(() => replayPatch(patch, base + 'stale', patch.path));
    assert.throws(() => replayPatch({ ...patch, diff: patch.diff.replace(/(@@ -\d+,)\d+/u, (_, start) => start + '99999') }, base, patch.path));
    assert.throws(() => replayPatch({ ...patch, path: 'fixtures/../package.json' }, base, patch.path));
  }
});

test('strict contracts reject unknown keys, versions and false verification claims', async () => {
  const report = await execute('heal', 'dom', 'ui-redesign');
  assert.throws(() => validateContract('report', { ...report, schemaVersion: 2 }));
  assert.throws(() => validateContract('report', { ...report, extra: true }));
  assert.throws(() => validateContract('report', { ...report, status: 'verified-repair' }));
  const verified = await execute('heal', 'api', 'api-v2');
  verified.verification.repair.result = 'fail';
  assert.throws(() => validateContract('report', verified));
});
