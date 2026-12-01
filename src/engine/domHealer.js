import { load } from 'cheerio';
import { result, skipped } from './contracts.js';

const attributes = { testid: 'data-testid', 'aria-label': 'aria-label', name: 'name', id: 'id' };
const text = ($, node) => $(node).text().trim().replace(/\s+/gu, ' ');

export function resolve($, locator) {
  const candidates = $('body *').toArray().filter((node) => {
    if (locator.scope && !$(node).parents('form').toArray().some((form) => $(form).attr('id') === locator.scope)) return false;
    if (Object.hasOwn(attributes, locator.by)) return $(node).attr(attributes[locator.by]) === locator.value;
    if (locator.by === 'text') return node.tagName === 'button' && text($, node) === locator.value;
    if (locator.by === 'role') {
      return node.tagName === 'button' && $(node).attr('role') === 'button' &&
        ($(node).attr('aria-label') ?? text($, node)) === locator.value;
    }
    return node.tagName === locator.value;
  });
  return locator.by === 'position' ? candidates.slice(locator.index, locator.index + 1) : candidates;
}

function observation($, locator) {
  const matches = resolve($, locator);
  return { matchCount: matches.length, targetId: matches.length === 1 ? $(matches[0]).attr('data-target') ?? null : null };
}

function candidateLocators($, node) {
  const candidates = [];
  for (const [by, score] of [['testid', 400], ['aria-label', 300], ['name', 200], ['id', 200]]) {
    const value = $(node).attr(attributes[by]);
    if (value) candidates.push({ locator: { by, value }, score });
  }
  const value = text($, node);
  if (node.tagName === 'button' && value) {
    candidates.push({ locator: { by: 'text', value }, score: 100 });
    const scope = $(node).parents('form').first().attr('id');
    if (scope) candidates.push({ locator: { by: 'text', value, scope }, score: 90 });
  }
  candidates.push({ locator: { by: 'tag', value: node.tagName }, score: 50 });
  return candidates;
}

export function domHealer({ baseline, html, heal, makePatch }) {
  const before = load(baseline.html);
  const after = load(html);
  const expected = { matchCount: 1, targetId: baseline.targetId };
  const observed = observation(after, baseline.locator);
  const matches = ({ matchCount, targetId }) => matchCount === 1 && targetId === baseline.targetId;
  const control = result(matches(observation(before, baseline.locator)));
  const mutation = result(matches(observed));
  const verification = { mode: 'static-dom', control, mutation, repair: skipped('No unique static repair was replayed') };
  const code = observed.matchCount === 0 ? 'missing' : observed.matchCount > 1 ? 'ambiguous' : 'wrong-target';
  const findings = mutation.result === 'pass' ? [] : [
    { code, location: '/baseline/locator', expected, observed, severity: 'breaking' },
  ];
  const status = control.result === 'fail' ? 'inconclusive' : findings.length ? 'drift' : 'clean';
  if (!heal || status !== 'drift') return { status, findings, verification };

  const targets = after('[data-target]').toArray().filter((node) => after(node).attr('data-target') === baseline.targetId);
  if (targets.length !== 1) return { status, findings, verification };
  const proven = candidateLocators(after, targets[0]).filter(({ locator }) =>
    matches(observation(before, locator)) && matches(observation(after, locator)));
  proven.sort((left, right) => right.score - left.score);
  if (!proven.length || proven[0].score === proven[1]?.score) return { status, findings, verification };

  const { patch, replay } = makePatch({ ...baseline, locator: proven[0].locator });
  const selector = replay.baseline.locator;
  const passed = matches(observation(before, selector)) && matches(observation(after, selector));
  verification.repair = result(passed);
  return { status, findings, verification, ...(passed ? { patch, selector } : {}) };
}
