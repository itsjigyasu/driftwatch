# Stage 2 — Plan

## System architecture

DriftWatch targets Node.js 22+ with ES modules. The CLI and Express dashboard call the same deterministic engine with a versioned baseline and a named fixture variant. The dashboard hosts the Live Chaos Playground and accepts only registered local fixture IDs and mutations. The CLI also exposes full browser verification for fixture-backed runs, including runs invoked by GitHub Actions.

| Component | Responsibility |
| --- | --- |
| API JSON schema differ | Validate response fixtures against the approved JSON Schema without coercion. Report stable JSON Pointers, failed keywords, and expected and observed values or kinds. |
| HTML/DOM selector differ and scorer | Parse static fixture HTML into a restricted DOM model. Detect missing, ambiguous, and wrong-target matches using baseline identity. Enumerate candidates from fixture evidence and rank them with fixed weights. Tied best candidates remain unresolved. Unsupported semantics require browser verification. |
| Playwright E2E adapter | Run isolated baseline and mutated pages, wait on explicit readiness, assert match count and target identity, and verify the intended action using observable fixture state. |
| Express dashboard and Chaos Playground | Show baseline, mutation, deterministic evidence, and candidate status. Apply one registered mutation at a time and present static checks with their verification mode. |
| CLI and GitHub Actions | Run fixture checks, optionally invoke the browser adapter, emit validated JSON and meaningful exit codes, and retain verification evidence in CI. |

Flow is baseline and variant → validated inputs → deterministic diff → candidate selection → replay and verification → report → optional AI explanation. API repairs require explicit contract approval and replay against accepted and rejected fixtures. DOM repairs require unique resolution, target identity, and intended action on both variants in Playwright.

## Architecture decision records

### ADR-001 — Deterministic evidence gates AI explanations

**Decision.** Run the control, reproduce the expected failure, and record verifier output before generating any AI explanation. Generate locator candidates only from observed fixture attributes and registered locator strategies. Render selector strings from validated structured data and keep AI text separate from those fields. No AI-authored selector enters a report or patch.

**Why.** A model cannot establish target identity, uniqueness, or browser behavior. Zero hallucinated selectors is an output invariant enforced by candidate provenance and replay. Static candidates remain provisional, and ambiguous candidates require review.

### ADR-002 — Static Playground engine with browser verification in CLI and CI

**Decision.** Keep browser binaries and browser processes out of the hosted Express deployment. Use the shared Node.js API/DOM engine for bounded local fixtures. Provide full browser verification through the CLI and GitHub Actions with a pinned Playwright/browser pair and isolated contexts.

**Why.** Static fixtures make the live interaction fast and predictable, while Playwright covers actual browser semantics and action behavior. Target a warm engine p95 below 50 ms and zero OOM events during the free-tier load gate. Limit request size, fixture size, and concurrency. Treat performance and memory as release gates measured against a documented deployment budget.

### ADR-003 — Versioned strict JSON contracts

**Decision.** Define three JSON Schema Draft 2020-12 contracts. Use a closed versioned envelope with all listed fields required, tagged variants for API and DOM evidence, and closed nested records except embedded response JSON and JSON Schema documents. Validate at every engine input and output boundary. Reject unsupported versions and malformed patches before use.

| Contract | Required fields and constraints |
| --- | --- |
| Baseline snapshot | `schemaVersion` (1), `fixtureId`, `fixtureRevision`, `kind` (api or dom), and `baseline`. API baseline holds `responseSchema` and `response`. DOM baseline holds `html`, structured `locator`, `targetId`, and `actionExpectation`. |
| Drift report | `schemaVersion` (1), `fixtureId`, `fixtureRevision`, `mutationId`, `kind`, `status` (clean, drift, inconclusive, verified-repair), `findings`, and `verification`. Every finding records a typed failure code, location, expected, and observed. Verification records mode (schema, static-dom, browser), replay command, and control, mutation, and repair outcomes. Each outcome uses pass, fail, or skipped with a reason for skipped checks. Static DOM evidence cannot yield verified-repair. An optional `patch` embeds the patch contract. |
| Unified diff patch | `schemaVersion` (1), `fixtureId`, `fixtureRevision`, `format` (unified-diff), `baseSha256` (64 lowercase hex characters), `path` (one repository-relative fixture path), and `diff` (UTF-8 text with LF). Parse hunk headers and counts separately from JSON validation. Require the parsed path to agree with the envelope and stay inside the registered fixture root, reject symlinks and binary changes, and verify the base hash before replaying a patch in an isolated copy. |

**Why.** Versioning and explicit verifier outcomes let the UI and CLI consume the same evidence. Stable finding order and serialization make repeated runs comparable. Reviewable patches stay tied to a known base revision.

## Planned folder structure

```text
src/
  engine/          Shared contracts, API differ, DOM differ/scorer, Playwright adapter
  playground/      Express dashboard, routes, and registered mutations
  cli/             Command entry points and report output
tests/
  fixtures/        Versioned baselines and isolated mutations
  unit/            Contracts, differ, scoring, and patch validation
  integration/     CLI and Express paths
  e2e/             Playwright action verification
.codex/
  skills/          Project-local evidence and verification workflows
.github/
  workflows/       Deterministic checks and Playwright CI
```

## Stage 3 — Build acceptance gates

- Run the registered fixtures through the CLI and Express dashboard. Require identical findings and stable ordering for identical inputs. The dashboard must run without a browser process.
- Reproduce all six Stage 1 cases. Assert the expected field path and schema keyword for each API failure. Assert match counts of 1→0, 1→2, and 1→1 with changed target identity for the DOM failures.
- Validate all three contracts at input and output. Return distinguishable CLI outcomes for clean findings, detected drift, and invalid input or verifier failure. Keep ambiguous repairs unresolved and block AI explanation until verification evidence is recorded.

## Stage 4 — Test acceptance gates

- Run unit and integration suites plus full Playwright in CI. Require passing controls, expected mutated failures, and passing approved repair replays. Browser replays must assert unique match, target identity, and action outcome on both page variants.
- Cover omitted required fields, type coercion, unknown properties, zero and duplicate matches, wrong-target matches, score ties, and unsupported and malformed contract versions. Reject malformed patch hunks, path escapes, stale base hashes, and failed verification promoted to verified-repair. Compare repeated report output byte for byte for the same inputs.
- Record the exact commands, fixture revisions, and outcomes. On the chosen free-tier configuration, benchmark the worst registered fixture at declared concurrency after warmup. Use at least 1,000 measured requests across a 10-minute load run. Require engine p95 below 50 ms, zero OOM kills or memory-related restarts, and peak RSS below the documented memory budget. Publish the configuration and measurements before claiming the targets are met.
