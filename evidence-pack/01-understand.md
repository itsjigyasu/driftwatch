# Stage 1 — Understand

## Problem

An API can keep returning HTTP 200 while its JSON contract changes. Clients may silently drop data, misparse values, or fail after deployment. KushoAI reported undocumented schema changes in 41% of APIs in its observed dataset within 30 days of initial test creation. [State of Agentic API Testing 2026](https://reports.kusho.ai/state-of-agentic-api-testing-2026)

Playwright locators can lose their target after a label change, match several nodes after a UI addition, or continue resolving while targeting the wrong control. Retries can make intermittent symptoms harder to diagnose. The Chaos Playground will reproduce each mutation independently against known local fixtures.

## API JSON drift

| Failure case | Deterministic verification |
| --- | --- |
| Required field removed. A successful response omits `/user/email`. | Validate both payloads against the same baseline schema. The baseline passes and the mutated response fails the `required` assertion for `email` under `/user`. |
| Field type changed. `/user/id` changes from the integer `123` to the string `"123"`. | Disable coercion. Assert the baseline passes and the mutated response reports a type mismatch at `/user/id`, with expected integer and observed string. |
| Undocumented field added. `/user/role` appears in a response whose `user` object has a closed schema. | Assert the baseline passes and the mutated response fails the `additionalProperties` check under `/user`, identifying `role` as the added field. |

## Playwright DOM selector drift

| Failure case | Deterministic verification |
| --- | --- |
| Accessible name changed. The checkout button is relabeled from “Place order” to “Submit order.” | After the fixture signals readiness, assert the exact role/name locator changes from one match to zero. A candidate must resolve uniquely on both variants and trigger the fixture’s checkout action. |
| Locator becomes ambiguous. A second “Save” button appears in a different form. | Assert the original unscoped locator changes from one match to two. A scoped candidate must resolve once in the intended form and update that form’s fixture state on both variants. |
| Locator matches the wrong element. A new “Remove” button is inserted before the “Edit” button targeted by a positional selector. | Assert the original locator still resolves once, but its accessible name and target identity differ from the baseline. Verify that the candidate opens the editor for the expected item on both variants using isolated fixture state. |

## Verification and non-goals

Use versioned baseline and mutated fixtures with fixed inputs, explicit readiness signals, and stable expected evidence. Require a passing control and an expected failure for each mutation. A schema repair requires explicit contract approval plus replay against the agreed accepted and rejected fixtures. A selector repair requires unique resolution and the intended action on both variants. Generate any AI explanation only after recording the deterministic evidence.

- Stage 1 excludes application code, fixtures, and CI workflows.
- Scope is JSON response structure and Playwright DOM locators. Exclude performance, availability, authentication, visual regression, non-JSON protocols, and general end-to-end test repair.
- Exclude production crawling, fault injection, and unattended edits to API contracts or tests.
- Exclude AI-only verdicts, automatic acceptance of drift, and repairs that weaken assertions or rely on arbitrary sleeps.
