import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateContract } from './contracts.js';

const root = new URL('../../', import.meta.url);
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const lines = (text) => {
  if (!text.endsWith('\n') || /[\r\0]/u.test(text)) throw new Error('Expected LF-terminated text');
  return text.slice(0, -1).split('\n');
};

export function fixtureText(path) {
  if (!/^fixtures\/[a-z0-9-]+\.(json|html)$/u.test(path)) throw new Error('Invalid fixture path');
  const folder = fileURLToPath(new URL('fixtures', root));
  const file = fileURLToPath(new URL(path, root));
  const info = lstatSync(file);
  if (!lstatSync(folder).isDirectory() || !info.isFile() || info.size > 65536) {
    throw new Error('Expected a regular fixture file no larger than 64 KiB');
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
}

export function replayPatch(patch, base, registeredPath) {
  validateContract('patch', patch);
  if (patch.path !== registeredPath || sha256(base) !== patch.baseSha256) throw new Error('Patch base mismatch');
  const [oldPath, newPath, header, ...body] = lines(patch.diff);
  const range = /^@@ -([1-9]\d*),([1-9]\d*) \+([1-9]\d*),([1-9]\d*) @@$/u.exec(header);
  if (oldPath !== '--- a/' + registeredPath || newPath !== '+++ b/' + registeredPath || !range) {
    throw new Error('Invalid patch header');
  }
  const [, oldStart, oldCount, newStart, newCount] = range.map(Number);
  const start = oldStart - 1;
  const source = lines(base);
  const before = [];
  const after = [];
  for (const line of body) {
    const [prefix] = line;
    if (![' ', '+', '-'].includes(prefix)) throw new Error('Invalid patch line');
    if (prefix !== '+') before.push(line.slice(1));
    if (prefix !== '-') after.push(line.slice(1));
  }
  if (oldStart !== newStart || before.length !== oldCount || after.length !== newCount ||
      start + oldCount > source.length || before.some((line, index) => line !== source[start + index])) {
    throw new Error('Invalid patch hunk');
  }
  return [...source.slice(0, start), ...after, ...source.slice(start + oldCount)].join('\n') + '\n';
}

export function makePatch(meta, path, base, replacement) {
  const before = lines(base);
  const after = lines(replacement);
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
  let oldEnd = before.length;
  let newEnd = after.length;
  while (oldEnd > prefix && newEnd > prefix && before[oldEnd - 1] === after[newEnd - 1]) {
    oldEnd -= 1;
    newEnd -= 1;
  }
  if (prefix === before.length && prefix === after.length) throw new Error('Patch must change the fixture');
  const start = Math.max(0, prefix - 3);
  const contextAbove = before.slice(start, prefix);
  const contextBelow = before.slice(oldEnd, oldEnd + 3);
  const context = contextAbove.length + contextBelow.length;
  const diff = ['--- a/' + path, '+++ b/' + path,
    '@@ -' + (start + 1) + ',' + (oldEnd - prefix + context) +
      ' +' + (start + 1) + ',' + (newEnd - prefix + context) + ' @@',
    ...contextAbove.map((line) => ' ' + line),
    ...before.slice(prefix, oldEnd).map((line) => '-' + line),
    ...after.slice(prefix, newEnd).map((line) => '+' + line),
    ...contextBelow.map((line) => ' ' + line),
  ].join('\n') + '\n';
  const patch = { ...meta, format: 'unified-diff', baseSha256: sha256(base), path, diff };
  return { patch, replay: replayPatch(patch, base, path) };
}
