import { isDeepStrictEqual } from 'node:util';

const string = { type: 'string' };
const id = { ...string, pattern: '^[a-z0-9][a-z0-9-]*$' };
const values = (...entries) => ({ enum: entries });
const record = (fields, optional = {}) => ({
  type: 'object', required: Object.keys(fields),
  properties: { ...fields, ...optional }, additionalProperties: false,
});
const version = { schemaVersion: { const: 1 }, fixtureId: id, fixtureRevision: id };
export const locatorSchema = record({
  by: values('testid', 'aria-label', 'name', 'id', 'text', 'tag', 'role', 'position'),
  value: string,
}, { index: { type: 'integer', minimum: 0 }, scope: string });
const patch = record({
  ...version, format: { const: 'unified-diff' },
  baseSha256: { ...string, pattern: '^[0-9a-f]{64}$' },
  path: { ...string, pattern: '^fixtures/[a-z0-9-]+\\.json$' },
  diff: string,
});
const outcome = { oneOf: [
  record({ result: values('pass', 'fail') }),
  record({ result: { const: 'skipped' }, reason: { ...string, minLength: 1 } }),
] };
const report = (kind, mode, statuses) => record({
  ...version, kind: { const: kind }, mutationId: id, status: values(...statuses),
  findings: { type: 'array', items: record({
    code: values('required', 'type', 'additionalProperties', 'removed', 'renamed', 'missing', 'ambiguous', 'wrong-target'),
    location: string, expected: {}, observed: {}, severity: values('breaking', 'non-breaking'),
  }) },
  verification: record({ mode: { const: mode }, replayCommand: string, control: outcome, mutation: outcome, repair: outcome }),
}, { patch });
const statuses = ['clean', 'drift', 'inconclusive'];
const draft = (schema) => ({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...schema });
export const contracts = {
  snapshot: draft({ oneOf: [
    record({ ...version, kind: { const: 'api' }, baseline: record({ responseSchema: { type: 'object' }, response: {} }) }),
    record({ ...version, kind: { const: 'dom' }, baseline: record({
      html: string, locator: locatorSchema, targetId: id, actionExpectation: record({ text: string }),
    }) }),
  ] }),
  report: draft({ oneOf: [
    report('api', 'schema', [...statuses, 'verified-repair']),
    report('dom', 'static-dom', statuses),
    report('dom', 'browser', [...statuses, 'verified-repair']),
  ] }),
  patch: draft(patch),
};

export function jsonKind(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

export const pointer = (parent, key) => parent + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');

// Supports the vocabulary used by the registered contracts and fixture schemas.
export function schemaIssues(schema, value, location = '') {
  const issues = [];
  const kind = jsonKind(value);
  const issue = (code, expected, observed, at = location) => issues.push({ code, location: at, expected, observed });
  if (schema.oneOf && schema.oneOf.filter((branch) => !schemaIssues(branch, value).length).length !== 1) {
    issue('oneOf', 'exactly one matching variant', kind);
  }
  if (Object.hasOwn(schema, 'const') && !isDeepStrictEqual(schema.const, value)) issue('const', schema.const, value);
  if (schema.enum && !schema.enum.some((entry) => isDeepStrictEqual(entry, value))) issue('enum', schema.enum, value);
  if (schema.type && ![schema.type].flat().some((type) => type === kind || (type === 'number' && kind === 'integer'))) {
    issue('type', schema.type, kind);
    return issues;
  }
  if (kind === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) issue('pattern', schema.pattern, value);
    if (schema.minLength && [...value].length < schema.minLength) issue('minLength', schema.minLength, value);
  }
  if (typeof value === 'number' && value < schema.minimum) issue('minimum', schema.minimum, value);
  if (kind === 'object') {
    const properties = schema.properties ?? {};
    for (const key of [...(schema.required ?? [])].sort()) {
      if (!Object.hasOwn(value, key)) issue('required', key, 'absent', pointer(location, key));
    }
    for (const key of Object.keys(value).sort()) {
      const at = pointer(location, key);
      if (Object.hasOwn(properties, key)) issues.push(...schemaIssues(properties[key], value[key], at));
      else if (schema.additionalProperties === false) issue('additionalProperties', 'absent', key, at);
    }
  }
  if (kind === 'array' && schema.items) {
    value.forEach((item, index) => issues.push(...schemaIssues(schema.items, item, pointer(location, String(index)))));
  }
  return issues;
}

export function validateContract(name, value) {
  if (schemaIssues(contracts[name], value).length) throw new Error('Invalid v1 ' + name + ' contract');
  if (name === 'snapshot' && value.kind === 'dom') {
    const { by, index, value: query } = value.baseline.locator;
    if (!query.length || (by === 'position') !== (index !== undefined) ||
        (['tag', 'position'].includes(by) && !/^[a-z][a-z0-9-]*$/u.test(query))) {
      throw new Error('Invalid structured fixture locator');
    }
  }
  if (name === 'report' && value.patch &&
      (value.patch.fixtureId !== value.fixtureId || value.patch.fixtureRevision !== value.fixtureRevision)) {
    throw new Error('Patch belongs to a different fixture or revision');
  }
  if (name === 'report' && value.status === 'verified-repair') {
    const { control, mutation, repair } = value.verification;
    if (control.result !== 'pass' || mutation.result !== 'fail' || repair.result !== 'pass' || !value.patch) {
      throw new Error('Verified repair requires a patch and passing replay evidence');
    }
  }
  return value;
}

export const result = (pass) => ({ result: pass ? 'pass' : 'fail' });
export const skipped = (reason) => ({ result: 'skipped', reason });
