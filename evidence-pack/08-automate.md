# Stage 8 — Automate

The [DriftWatch CI workflow](../.github/workflows/driftwatch-ci.yml) runs on pushes, pull requests, manual dispatch, and nightly at `0 2 * * *` UTC. It installs dependencies, runs tests and the benchmark, checks registered API and DOM fixture drift, and uploads JSON reports as a GitHub Actions artifact.

An optional job runs `codex exec` only when `OPENAI_API_KEY` is configured. The custom skills in [`.codex/skills/`](../.codex/skills/) describe the API analysis, DOM healing, and evidence logging workflows.
