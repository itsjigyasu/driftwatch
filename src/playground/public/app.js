const controls = [...document.querySelectorAll('[data-mutation]')];
const buttons = [...document.querySelectorAll('button')];
const byId = (id) => document.getElementById(id);
const verdict = byId('verdict');
const assertions = byId('assertions');
const findings = byId('findings');
let mutationId = 'healthy';
let kind = 'api';

function clear(message) {
  verdict.textContent = message;
  verdict.className = 'verdict';
  assertions.replaceChildren();
  findings.replaceChildren();
  byId('patch').textContent = '';
  byId('patch-box').hidden = true;
  byId('replay').textContent = '';
}

for (const control of controls) {
  control.addEventListener('click', () => {
    mutationId = control.dataset.mutation;
    kind = mutationId === 'ui-redesign' ? 'dom' : 'api';
    byId('fixture').textContent = kind.toUpperCase() + ' · ' + mutationId;
    for (const button of controls) button.setAttribute('aria-pressed', String(button === control));
    clear(mutationId === 'healthy' ? 'Healthy baseline selected.' : 'Mutation ready. Run a check to inspect the drift.');
  });
}

function assertion(name, outcome, expected = 'pass') {
  const item = document.createElement('li');
  const matches = outcome.result === expected;
  item.className = outcome.result === 'skipped' ? '' : matches ? 'pass' : 'fail';
  item.textContent = name + ' · ' + (outcome.result === 'skipped' ? outcome.reason
    : matches && expected === 'fail' ? 'reproduced' : outcome.result);
  assertions.append(item);
}

async function verify(command) {
  clear('Running deterministic checks…');
  for (const button of buttons) button.disabled = true;
  try {
    const response = await fetch('/api/' + command, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, mutationId }),
    });
    const report = await response.json();
    if (!response.ok) throw new Error(report.error ?? 'Verification failed');
    const { control, mutation, repair, mode, replayCommand } = report.verification;
    const staticProof = mode === 'static-dom' && repair.result === 'pass';
    const success = staticProof || ['clean', 'verified-repair'].includes(report.status);
    verdict.className = 'verdict ' + (success ? 'pass' : 'fail');
    verdict.textContent = staticProof ? 'Unique target match verified on both snapshots. Browser action pending.'
      : report.status === 'verified-repair' ? 'Schema repair verified against accepted and rejected fixtures.'
        : report.status === 'clean' ? 'Healthy baseline confirmed.' : report.status === 'drift' ? 'Drift detected.' : 'Verification inconclusive.';
    assertion('Baseline control', control);
    assertion('Original assertion on selected fixture', mutation, success && report.patch ? 'fail' : 'pass');
    if (command === 'heal') assertion(staticProof ? 'Static unique match · matchCount = 1' : 'Repair replay', repair);
    for (const finding of report.findings) {
      const detail = document.createElement('p');
      detail.className = 'finding';
      detail.textContent = finding.severity + ' · ' + finding.code + ' · ' + finding.location
        + ' · expected ' + JSON.stringify(finding.expected) + ' · observed ' + JSON.stringify(finding.observed);
      findings.append(detail);
    }
    byId('replay').textContent = replayCommand;
    if (report.patch) {
      byId('patch').textContent = report.patch.diff;
      byId('patch-box').hidden = false;
    }
  } catch (error) {
    verdict.className = 'verdict fail';
    verdict.textContent = error.message;
  } finally {
    for (const button of buttons) button.disabled = false;
  }
}

byId('check').addEventListener('click', () => verify('check'));
byId('heal').addEventListener('click', () => verify('heal'));
