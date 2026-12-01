# Model routing log

The model and effort columns distinguish the policy route from runtime information. Unverified runtime details are marked explicitly.

| Date | Stage | Task | Model | Reasoning Effort | Rationale | Verification Result |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-01 | Stage 1: Understand | Define scope, failure cases, and verification criteria | Balanced (policy tier) | Medium (policy target) | Understand requires weighing contract impact, reproducibility, and repair criteria across API and DOM drift. | Staged file list and whitespace checks passed. Application tests were skipped because Stage 1 has no implementation. |
| 2026-12-01 | Stage 2: Plan | Define architecture, contracts, and verification gates | GPT-6 family (exact variant unverified), Frontier policy tier | High policy target (actual effort unverified) | High is the policy choice for hard-to-reverse architecture decisions about verifier authority, deployment boundaries, and versioned contracts. | Staged file list and whitespace checks passed. Application tests were skipped because Stage 2 is documentation only. |
| 2026-12-01 | Stage 3: Build | Implement the deterministic engines, CLI, Chaos Playground, and project skills | GPT-6 family (exact variant unverified), Balanced policy tier | Medium policy target (actual effort unverified) | Build required coordinating contract boundaries and deterministic replay across shared entry points. | Seven local tests passed. HTTP smoke passed at localhost:3000 and Chromium verified three DOM repairs. |
