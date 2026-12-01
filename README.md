# DriftWatch

**Detect silent API JSON contract changes and broken Playwright locators with deterministic evidence.** DriftWatch reproduces known drift against versioned fixtures, reports exact findings, and proposes replayable repairs.

## Chaos Playground

Run `npm install` and `npm start`, then open [localhost:3000](http://localhost:3000). Choose **Simulate API Breaking Change** or **Simulate UI Redesign**, click **Run DriftWatch Check** to inspect the failure, then **Heal & Verify** to replay the repair and view its patch. Reset to the healthy baseline whenever needed.

## CLI

```sh
npm run cli -- check api healthy
npm run cli -- check api api-v2
npm run cli -- heal api api-v2
npm run cli -- check dom ui-redesign
npm run cli -- heal dom ui-redesign --browser
```

Exit status is `0` for healthy or verified results, `1` for detected drift, and `2` for invalid input or verifier failure. Install Playwright and Chromium for `--browser` runs.

## Verified locally

| Measure | Result |
| --- | --- |
| Test run | 13 passed, 0 failed, 3 skipped (optional Chromium checks disabled) |
| Engine benchmark | 11.98 ms p95 per cycle |
| Peak RSS | 83.15 MB |

The benchmark is a local engine measurement. See [test evidence](evidence-pack/04-test.md) for the browser-enabled run and benchmark details.

## Architecture

[Open the DriftWatch architecture diagram](docs/architecture.svg)

## Evidence

Browse the [master evidence pack index](evidence-pack/EVIDENCE_PACK.md) for the project decisions, implementation, verification records, and review history.
