import { apiDiffer } from './apiDiffer.js';
import { domHealer } from './domHealer.js';
import { validateContract, result, skipped } from './contracts.js';
import { fixtureText, makePatch } from './patch.js';

const api = {
  healthy: ['api-baseline', null],
  'api-v2': ['api-baseline', 'api-v2.json'],
  'api-removed': ['api-baseline', 'api-removed.json'],
  'api-type': ['api-baseline', 'api-type.json'],
  'api-added': ['api-baseline', 'api-added.json'],
};
const dom = {
  healthy: ['checkout', null],
  'ui-redesign': ['checkout', 'ui-redesign.html'],
  'ui-duplicate': ['profile', 'ui-duplicate.html'],
  'ui-wrong-target': ['item', 'ui-wrong-target.html'],
};

export class InputError extends Error {}

export async function run({ command, kind, mutationId = 'healthy', browser = false }) {
  const variants = kind === 'api' ? api : kind === 'dom' ? dom : {};
  if (!['check', 'heal'].includes(command) || !Object.hasOwn(variants, mutationId) || (browser && kind !== 'dom')) {
    throw new InputError('Choose check or heal, api or dom, and a registered mutation. Browser mode supports DOM.');
  }
  const [baselineId, variant] = variants[mutationId];
  const path = 'fixtures/' + baselineId + '.json';
  const base = fixtureText(path);
  const snapshot = validateContract('snapshot', JSON.parse(base));
  if (snapshot.kind !== kind) throw new Error('Fixture kind mismatch');
  const { schemaVersion, fixtureId, fixtureRevision, baseline } = snapshot;
  const meta = { schemaVersion, fixtureId, fixtureRevision };
  const options = {
    baseline, heal: command === 'heal',
    makePatch(revised) {
      const replacement = JSON.stringify({ ...snapshot, baseline: revised }, null, 2) + '\n';
      const { patch, replay } = makePatch(meta, path, base, replacement);
      return { patch, replay: validateContract('snapshot', JSON.parse(replay)) };
    },
  };
  const payload = variant ? fixtureText('fixtures/' + variant) : null;
  let evidence;
  if (kind === 'api') {
    const response = payload === null ? baseline.response : JSON.parse(payload);
    // Approval is bound to the checked-in migration example and its acceptance fixtures.
    const approval = mutationId === 'api-v2' ? {
      accepted: [{ user: { id: '123', emailAddress: 'dev@example.test' } }, { user: { id: '456', emailAddress: 'other@example.test' } }, response],
      rejected: [baseline.response, { user: { id: '123' } }, { user: { id: '123', emailAddress: 'dev@example.test', role: 'viewer' } }],
    } : undefined;
    evidence = apiDiffer({ ...options, response, approval });
  } else {
    const html = payload ?? baseline.html;
    const { selector, ...staticEvidence } = domHealer({ ...options, html });
    evidence = staticEvidence;
    if (browser) {
      const { browserVerifier } = await import('./browserVerifier.js');
      const actual = await browserVerifier({ baseline, html, selector });
      // Require the browser verdict to agree with the static reproduction.
      const agrees = actual.mutation === (evidence.verification.mutation.result === 'pass');
      evidence.status = !actual.control || !agrees ? 'inconclusive'
        : actual.mutation ? 'clean' : actual.repair ? 'verified-repair' : 'drift';
      if (evidence.status !== 'verified-repair') delete evidence.patch;
      evidence.verification = {
        mode: 'browser', control: result(actual.control), mutation: result(actual.mutation),
        repair: actual.repair === undefined ? skipped('No unique static candidate') : result(actual.repair),
      };
    }
  }
  evidence.verification.replayCommand = ['npm run cli --', command, kind, mutationId, ...(browser ? ['--browser'] : [])].join(' ');
  return validateContract('report', { ...meta, kind, mutationId, ...evidence });
}
