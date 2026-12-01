import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { apiDiffer } from '../src/engine/apiDiffer.js';
import { domHealer } from '../src/engine/domHealer.js';

test('API reports escaped nested pointers, array item types, and nullability shifts', () => {
  const responseSchema = {
    type: 'object', properties: {
      'a/b~c': { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
      numbers: { type: 'array', items: { type: 'number' } },
      nullable: { type: ['string', 'null'] },
      strict: { type: 'string' },
    },
  };
  const baseline = { responseSchema, response: { 'a/b~c': { name: 'A' }, numbers: [1, 2], nullable: null, strict: 'A' } };
  const response = { 'a/b~c': {}, numbers: [1, '2'], nullable: 'A', strict: null };
  const report = apiDiffer({ baseline, response });
  assert.equal(report.verification.control.result, 'pass');
  assert.equal(report.verification.mutation.result, 'fail');
  assert.deepEqual(report.findings.map(({ code, location, observed }) => [code, location, observed]), [
    ['required', '/a~1b~0c/name', 'absent'],
    ['type', '/numbers/1', 'string'],
    ['type', '/strict', 'null'],
  ]);
});

test('API rename evidence rejects equal-value ties and classifies optional renames', () => {
  const baseline = {
    responseSchema: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' } } } },
    response: [{ from: 'same' }],
  };
  const check = (response) => apiDiffer({ baseline, response }).findings.filter(({ code }) => code === 'renamed');
  assert.deepEqual(check([{ to: 'same' }]), [
    { code: 'renamed', location: '/0/from', expected: 'from', observed: 'to', severity: 'non-breaking' },
  ]);
  assert.deepEqual(check([{ to: 'same', other: 'same' }]), []);
});

const target = '<button data-target="save" data-testid="save">Save</button>';
for (const [label, html, code] of [
  ['duplicates', target.repeat(2), 'ambiguous'],
  ['missing', '<button data-testid="save">Decoy</button>', 'wrong-target'],
  ['script-looking snapshot', '<script>/* inert fixture marker */</script><button>Other</button>', 'missing'],
]) {
  test('DOM declines unsafe repair for ' + label, () => {
    const report = domHealer({
      baseline: { html: target, locator: { by: 'testid', value: 'save' }, targetId: 'save' },
      html, heal: true, makePatch: () => assert.fail('Unresolved target must never produce a patch'),
    });
    assert.equal(report.findings[0].code, code);
    assert.equal(report.status, 'drift');
    assert.equal(report.verification.repair.result, 'skipped');
    assert.equal(report.patch, undefined);
    assert.equal(report.selector, undefined);
  });
}

test('CLI rejects missing fixture files, malformed JSON, and unsupported flags with exit 2', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'driftwatch-cli-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await Promise.all([
    cp(resolve('src'), join(root, 'src'), { recursive: true }),
    cp(resolve('fixtures'), join(root, 'fixtures'), { recursive: true }),
    cp(resolve('package.json'), join(root, 'package.json')),
    symlink(resolve('node_modules'), join(root, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir'),
  ]);
  function invalid(args, message) {
    const execution = spawnSync(process.execPath, ['src/cli/driftwatch.js', ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(execution.status, 2, execution.stderr);
    assert.equal(execution.stdout, '');
    assert.match(execution.stderr, message);
  }
  invalid(['check', 'dom', '--unknown'], /Usage/u);
  invalid(['check', 'dom', '--browser', '--browser'], /Usage/u);
  invalid(['check', 'api', '--browser'], /Browser mode supports DOM/u);
  const variant = join(root, 'fixtures', 'api-v2.json');
  await rm(variant);
  invalid(['check', 'api', 'api-v2'], /ENOENT/u);
  await writeFile(variant, '{"user":');
  invalid(['check', 'api', 'api-v2'], /JSON/u);
});
