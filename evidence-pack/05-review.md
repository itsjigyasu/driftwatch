# Stage 5 — Review and security hardening

Reviewed the Stage 3 source and PR #2 against `AGENTS.md`. The PR was open and had no submitted GitHub reviews at the start of this pass.

| Finding | Fix and verification |
| --- | --- |
| Browser fixture pages could execute scripts from the HTML snapshot. See `src/engine/browserVerifier.js:20`. | Serve the fixture at an intercepted test origin with a restrictive response CSP. Block further requests and service workers. Install the action harness through Playwright and record only trusted clicks on the expected target. A browser test confirmed that a harmless fixture-authored DOM change was blocked while the click still verified. |
| JSON reports and static assets lacked defense-in-depth response controls. See `src/playground/server.js:7` and `src/playground/public/app.js:68`. | Enable JSON escaping, add CSP and MIME sniffing protection, and retain text-only rendering for findings and patches. The HTTP regression tests check headers and reject raw HTML, malformed JSON, and oversized requests. Chromium confirms that script-looking report text creates zero script elements. |
| Browser reports could carry a static patch after failed or inconclusive browser replay. See `src/engine/run.js:63`. | Withhold the patch in browser mode unless both variants pass the selected action replay and the control and mutation meet the verification gate. Static DOM mode continues to label its proof as provisional. |
| Nullable type unions were rejected and rename analysis skipped array entries. See `src/engine/apiDiffer.js:8` and `src/engine/apiDiffer.js:30`. | Validate nonempty type unions, report array indices in drift locations, and classify unique equal-value rename candidates against schema requirements. Tests cover escaped nested pointers, coercion-free array items, nullability, and rename ties. |
| The CLI did not distinguish unsupported switches from fixture IDs. See `src/cli/driftwatch.js:6`. | Reject unknown and repeated flags with exit 2. An isolated checkout test removes a registered fixture, supplies malformed JSON, and checks that neither failure writes a JSON verdict to stdout. |
| Missing and ambiguous DOM target paths lacked direct safe-failure coverage. See `src/engine/domHealer.js:54`. | Added regressions for duplicate target identity, an absent target with a decoy selector match, a script-looking snapshot, and tied selector scores. Each unresolved case produces no patch or invented selector. |

## PR #2 audit

- Matched all three changed selector scenarios against real Chromium runs. Each passed the control, reproduced the drift, and required uniqueness, target identity, and the expected click result on both repaired variants.
- Reviewed source shell boundaries. Production code invokes no shell, and the workflow uses a fixed mutation list with quoted shell substitutions. The CLI accepts registered IDs and rejects unsupported switches. Patch replay checks the registered file path, expected hash, and hunk before returning an in-memory replacement.
- Reviewed staged file scope and dependency policy. Express and Cheerio remain the only declared runtime dependencies. Playwright is provisioned by the workflow. The commit excludes credentials and lockfiles.
- Recorded executed checks and the local benchmark separately in [Stage 4 evidence](04-test.md). Verification is deterministic and supplies the verdict before any explanation.
- The local audit is complete. The separate GitHub `@codex review` is requested on the updated PR and its result is tracked on GitHub. [PR #2](https://github.com/itsjigyasu/driftwatch/pull/2)
