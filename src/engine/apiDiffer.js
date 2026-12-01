import { isDeepStrictEqual } from 'node:util';
import { jsonKind, pointer, schemaIssues, result, skipped } from './contracts.js';

const responseTypes = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);
const keywords = new Set(['type', 'properties', 'required', 'additionalProperties', 'items']);

function assertSupportedSchema(schema) {
  const types = Array.isArray(schema?.type) ? schema.type : [schema?.type];
  if (jsonKind(schema) !== 'object' || !types.length || new Set(types).size !== types.length ||
      types.some((type) => !responseTypes.has(type)) ||
      Object.keys(schema).some((key) => !keywords.has(key))) throw new Error('Unsupported fixture response schema');
  if (Object.hasOwn(schema, 'properties')) {
    if (!types.includes('object') || jsonKind(schema.properties) !== 'object') throw new Error('Invalid fixture properties');
    Object.values(schema.properties).forEach(assertSupportedSchema);
  }
  if (Object.hasOwn(schema, 'required') &&
      (!types.includes('object') || !Array.isArray(schema.required) ||
       schema.required.some((key) => typeof key !== 'string') ||
       new Set(schema.required).size !== schema.required.length)) throw new Error('Invalid fixture required fields');
  if (Object.hasOwn(schema, 'additionalProperties') &&
      (!types.includes('object') || typeof schema.additionalProperties !== 'boolean')) {
    throw new Error('Unsupported fixture additionalProperties');
  }
  if (Object.hasOwn(schema, 'items')) {
    if (!types.includes('array')) throw new Error('Invalid fixture items');
    assertSupportedSchema(schema.items);
  }
}

function renames(schema, baseline, response, at = '') {
  if (Array.isArray(baseline) && Array.isArray(response)) {
    return baseline.slice(0, response.length).flatMap((entry, index) =>
      renames(schema.items ?? {}, entry, response[index], pointer(at, String(index))));
  }
  if (jsonKind(baseline) !== 'object' || jsonKind(response) !== 'object') return [];
  const keys = Object.keys(baseline).sort();
  const removed = keys.filter((key) => !Object.hasOwn(response, key));
  const added = Object.keys(response).sort().filter((key) => !Object.hasOwn(baseline, key));
  const findings = [];
  for (const key of removed) {
    const matches = added.filter((name) => isDeepStrictEqual(baseline[key], response[name]));
    if (matches.length !== 1 || removed.filter((name) => isDeepStrictEqual(baseline[name], response[matches[0]])).length !== 1) continue;
    findings.push({ code: 'renamed', location: pointer(at, key), expected: key, observed: matches[0], severity: schema.required?.includes(key) || (schema.additionalProperties === false && !Object.hasOwn(schema.properties ?? {}, matches[0])) ? 'breaking' : 'non-breaking' });
  }
  for (const key of keys.filter((name) => Object.hasOwn(response, name))) {
    const property = Object.hasOwn(schema.properties ?? {}, key) ? schema.properties[key] : {};
    findings.push(...renames(property, baseline[key], response[key], pointer(at, key)));
  }
  return findings;
}

// Approved demo migration. A rename elsewhere remains a finding for review.
function usersV2Schema(schema) {
  const revised = structuredClone(schema);
  const user = revised.properties.user;
  user.properties.id = { type: 'string' };
  user.properties.emailAddress = user.properties.email;
  delete user.properties.email;
  user.required = ['emailAddress', 'id'];
  return revised;
}

export function apiDiffer({ baseline, response, heal, approval, makePatch }) {
  const { responseSchema, response: controlResponse } = baseline;
  assertSupportedSchema(responseSchema);
  const control = result(!schemaIssues(responseSchema, controlResponse).length);
  const violations = schemaIssues(responseSchema, response);
  const findings = [
    ...violations.map((issue) => ({ ...issue, severity: 'breaking' })),
    ...renames(responseSchema, controlResponse, response),
  ];
  // Schema-compatible shape changes are informational drift.
  function compatibleChanges(schema, original, current, at = '') {
    if (Array.isArray(original) && Array.isArray(current)) {
      original.slice(0, current.length).forEach((entry, index) =>
        compatibleChanges(schema.items ?? {}, entry, current[index], pointer(at, String(index))));
      return;
    }
    if (jsonKind(original) !== 'object' || jsonKind(current) !== 'object') return;
    for (const key of Object.keys(original).sort()) {
      if (!Object.hasOwn(current, key) && !schema.required?.includes(key)) {
        findings.push({ code: 'removed', location: pointer(at, key), expected: key, observed: 'absent', severity: 'non-breaking' });
      }
    }
    for (const key of Object.keys(current).sort()) {
      const location = pointer(at, key);
      const property = Object.hasOwn(schema.properties ?? {}, key) ? schema.properties[key] : undefined;
      if (!Object.hasOwn(original, key) && !property && schema.additionalProperties !== false) {
        findings.push({ code: 'additionalProperties', location, expected: 'absent', observed: key, severity: 'non-breaking' });
      } else if (Object.hasOwn(original, key) && (property || schema.additionalProperties !== false)) compatibleChanges(property ?? {}, original[key], current[key], location);
    }
  }
  compatibleChanges(responseSchema, controlResponse, response);
  const mutation = result(!violations.length);
  const verification = { mode: 'schema', control, mutation, repair: skipped('No registered approved repair was replayed') };
  const status = control.result === 'fail' ? 'inconclusive' : findings.length ? 'drift' : 'clean';
  if (!heal || !approval || status !== 'drift' || mutation.result !== 'fail') return { status, findings, verification };

  const { patch, replay } = makePatch({ ...baseline, responseSchema: usersV2Schema(responseSchema), response });
  const repaired = replay.baseline.responseSchema;
  assertSupportedSchema(repaired);
  const passed = approval.accepted.every((value) => !schemaIssues(repaired, value).length) &&
    approval.rejected.every((value) => schemaIssues(repaired, value).length > 0);
  verification.repair = result(passed);
  return { status: passed ? 'verified-repair' : 'drift', findings, verification, ...(passed ? { patch } : {}) };
}
