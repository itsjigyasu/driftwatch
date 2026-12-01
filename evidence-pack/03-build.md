# Stage 3 — Build

## Built modules

- The Node.js ES-module package uses Express and Cheerio as its only declared dependencies. The shared engine validates v1 baseline, report, and patch envelopes, checks JSON schema drift without coercion, scores fixture-derived locator candidates, and replays Git-compatible patches in memory against a hashed base.
- The API differ distinguishes contract violations from compatible shape changes and reports a rename candidate only for a unique equal-value pair. The checked-in users v2 migration is the sole approved schema repair. The engine requires accepted and rejected replay fixtures before issuing a verified report.
- The DOM engine checks target identity and match count, ranks existing selector evidence, and withholds tied candidates. The browser-free dashboard can confirm static uniqueness on both snapshots. CLI browser mode separately checks readiness, unique target identity, and action results in isolated Chromium contexts.
- The CLI and Playground use the same fixture registry and report engine. GitHub Actions installs a pinned Playwright toolchain separately and captures browser reports on Node 22.
- The API drift analyzer, DOM selector healer, and evidence logger skills were validated with the skill-creator validator.

## Local verification

Local runtime was Node 26.13.1 with Playwright 1.65.1 and Chromium 159.0.8154.6. The registered snapshots were revision `v1`.

| Command or check | Observed result |
| --- | --- |
| `npm install --no-package-lock` | Installed the runtime dependencies. No project lockfile was generated. |
| `npm test` | Seven tests passed, including all six planned drift cases, tie handling, Git patch applicability, strict envelope checks, HTTP parity, and CLI exit codes. |
| `npm run cli -- check api healthy` and `npm run cli -- check dom healthy` | Healthy reports, exit 0. |
| `npm run cli -- check api api-v2` and `npm run cli -- check dom ui-redesign` | Drift reproduced, exit 1. API findings include the missing field, type change, added field, and rename candidate. The original DOM locator matched zero nodes. |
| `npm run cli -- heal api api-v2` | Schema repair verified against accepted and rejected fixtures, exit 0. |
| `npm run cli -- heal dom ui-redesign` | Unique static matches and a passing patch replay, exit 1 while browser verification is pending. An unregistered mutation exits 2. |
| `npm run cli -- heal dom <mutation> --browser` with `ui-redesign`, `ui-duplicate`, and `ui-wrong-target` | Each returned exit 0 and `verified-repair`. Each control passed, the original mutated check failed, and the patched locator performed the expected action on both variants. |
| `DRIFTWATCH_SMOKE_URL=http://localhost:3000 node --test tests/http.test.js` with the server running | Dashboard, assets, `GET /api/health`, `POST /api/check`, and `POST /api/heal` returned HTTP 200. API and DOM fixtures both ran healthy → drift → repair replay → healthy. The DOM HTTP result was static verification. An unknown mutation returned HTTP 400. |
| Chromium dashboard navigation at 1280 px and 390 px | Both break controls produced red drift results with findings. Heal produced green repair assertions and a visible patch. Reset restored the healthy view. No page exceptions or horizontal overflow were observed. |

The API validator supports the registered fixture schema vocabulary and rejects unsupported keywords. The free-tier load and memory targets require the Stage 4 deployment benchmark.
