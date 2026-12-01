---
name: dom-selector-healer
description: Diagnose DriftWatch DOM locator drift and verify selector candidates against fixture snapshots and Playwright.
---

Run `npm run cli -- check dom <mutation>` and inspect the match count and target identity. Use `heal` to rank observed candidates. Leave tied top scores unresolved. Static replay establishes uniqueness and identity in the fixture snapshots. Use `--browser` with an installed Playwright module to verify the fixture action on both variants before reporting browser verification.
