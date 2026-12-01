# DriftWatch engineering instructions

## Scope

DriftWatch detects and verifies drift in JSON API response schemas and Playwright DOM locators. It can propose schema and locator repairs and verify them against fixed inputs. The built-in Chaos Playground will reproduce known API and DOM mutations with local fixtures. Stage 1 (Understand) is documentation only.

## Engineering rules

- Run deterministic verification before generating any AI explanation. Record the baseline, fixture or seed, exact command, and observed result. An AI suggestion is a candidate and carries no verification authority.
- Require a passing baseline, a reproduced failure under mutation, and a passing replay after a proposed repair before calling a case healed. For DOM repairs, verify unique resolution and intended behavior on baseline and mutated pages. Escalate ambiguous candidates for review.
- Inspect staged changes before committing. Never commit secrets. Stage lockfiles only for an intentional dependency change or an explicit project decision, and review their diffs.
- Never claim tests pass without running them. Report failures and checks that were skipped or blocked, with the reason.

## PR review with @codex review

- Flag any new or changed selector without evidence of unique resolution and the intended element or action on the baseline and applicable mutated fixtures.
- Flag missing edge-case tests for changed behavior, including absent fields, wrong types, missing or duplicate locator matches, and ambiguous repairs where applicable.
- Flag unsafe shell commands, including destructive operations on unchecked paths, unquoted user input passed to shells, and commands that expose credentials.
- Cite the file and line, explain the failure mode, and identify the verification needed to resolve each finding.

## Model & Reasoning-Effort Policy

| Model tier | Reasoning effort | Route |
| --- | --- | --- |
| Fast | Low | Routine documentation edits and formatting |
| Balanced | Medium | Understand, Build, Test, and Automate |
| Frontier | High | Plan, Debugging, and Security Review |

Use the stage or task intent to route mixed work. Record the policy tier, actual model and effort when known, the rationale, and the observed verification result in the model routing log. Document any deviation from the policy.
