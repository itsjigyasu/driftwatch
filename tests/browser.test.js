import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserVerifier } from '../src/engine/browserVerifier.js';
import { run } from '../src/engine/run.js';

const options = { skip: process.env.DRIFTWATCH_TEST_BROWSER !== '1', timeout: 30000 };

test('Chromium verifies action replay for all three DOM mutations', options, async () => {
  for (const mutationId of ['ui-redesign', 'ui-duplicate', 'ui-wrong-target']) {
    const report = await run({ command: 'heal', kind: 'dom', mutationId, browser: true });
    assert.equal(report.status, 'verified-repair');
    const { control, mutation, repair } = report.verification;
    assert.deepEqual([control.result, mutation.result, repair.result], ['pass', 'fail', 'pass']);
  }
});

test('Chromium blocks fixture-authored scripts but still verifies a trusted click', options, async () => {
  const button = '<button data-target="save" data-testid="save" data-action="Saved">Save</button>';
  const html = button + "<script>document.querySelector('button').remove()</script>";
  const baseline = {
    html: button, locator: { by: 'testid', value: 'save' }, targetId: 'save',
    actionExpectation: { text: 'Saved' },
  };
  assert.deepEqual(await browserVerifier({ baseline, html }), { control: true, mutation: true, repair: undefined });
});
