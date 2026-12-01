# Stage 4 — Test

Ran on Windows with Node 26.13.1 and the pinned Playwright 1.65.1 / Chromium 159.0.8154.6 pair. The registered API and DOM fixture baselines are revision `v1`. Browser tests were enabled with `DRIFTWATCH_TEST_BROWSER=1`. The browser-enabled `npm test` and the directly captured `node --test` run each passed all 16 tests.

## Coverage

- API tests cover missing required fields, type changes, closed and open properties, escaped nested paths, array-element types, nullable and non-nullable fields, rename ties, and approved schema replay.
- DOM tests cover missing and wrong targets, duplicate matches, tied candidates, script-looking snapshot content, and Chromium action replay of all three registered mutations.
- CLI tests cover healthy, drift, and invalid exit codes, missing fixtures, malformed file contents, duplicated and unsupported flags, and CLI/report parity.
- HTTP and dashboard tests cover safe rendering, browser security headers, malformed requests, rejection of raw snapshots, body limits, and replay parity. Patch tests cover deterministic output, Git applicability, invalid hunks, path escapes, and stale base hashes.

## Exact node --test output

```text
✔ Chromium verifies action replay for all three DOM mutations (18412.4525ms)
✔ Chromium blocks fixture-authored scripts but still verifies a trusted click (5567.7961ms)
✔ the six planned failures reproduce against passing controls (146.5732ms)
✔ open API additions are distinguished from breaking changes (0.6398ms)
✔ same-weight selectors leave repair unresolved (5.6456ms)
✔ approved migration and static locator patches replay deterministically and apply with Git (208.06ms)
✔ strict contracts reject unknown keys, versions and false verification claims (11.3055ms)
✔ API reports escaped nested pointers, array item types, and nullability shifts (7.0804ms)
✔ API rename evidence rejects equal-value ties and classifies optional renames (1.1709ms)
✔ DOM declines unsafe repair for duplicates (15.7697ms)
✔ DOM declines unsafe repair for missing (2.481ms)
✔ DOM declines unsafe repair for script-looking snapshot (3.2942ms)
✔ CLI rejects missing fixture files, malformed JSON, and unsupported flags with exit 2 (16341.8473ms)
▶ HTTP playground serves the dashboard and replays both repairs
  ✔ dashboard renders script-looking findings and patch as literal text (7675.8396ms)
✔ HTTP playground serves the dashboard and replays both repairs (11183.887ms)
✔ CLI emits CI-friendly exit codes and the same reports as the engine (13360.4336ms)
ℹ tests 16
ℹ suites 0
ℹ pass 16
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 28384.2977
```

## Benchmark

`npm run bench` measured 50 consecutive local cycles after five warmup cycles. Each cycle ran one check and one heal for `api-v2` and `ui-redesign`. It measured the browser-free shared engine with fixture reads, assertions, and patch replay in a standalone process. Peak RSS is the lifetime process high-water mark in decimal MB.

```text
>@0.1.0 bench
> node scripts/benchmark.js

50 measured cycles (200 engine calls), 5 warmup cycles
p95 cycle latency: 11.98 ms (target <50 ms)
Peak RSS: 83.15 MB (target <150 MB)
```

Both local targets passed. The ADR-002 release gate still requires the Stage 2 deployment procedure on the chosen free-tier instance, including the concurrent load, 1,000-request minimum, ten-minute run, and OOM/restart observation.
