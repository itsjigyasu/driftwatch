---
name: api-drift-analyzer
description: Reproduce DriftWatch JSON response contract drift and evaluate a proposed schema patch against registered fixtures.
---

Run `npm run cli -- check api <mutation>` and record the expected keyword and JSON Pointer. Treat same-value removed and added keys as rename candidates only when the pairing is unique. Use `heal` to see a proposed patch. Require registered approval and passing accepted and rejected replays before reporting a verified repair.
