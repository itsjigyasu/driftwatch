# Stage 7 — Ship preparation

The Express server binds to `0.0.0.0` and uses the assigned `PORT`, falling back to `3000` for local work. The [Render blueprint](../render.yaml) configures a free Node web service with `npm install`, `npm start`, and health check `/api/health`.

Local verification includes the Node test suite and engine benchmark. CI adds browser verification and fixture checks. Confirm the health endpoint and dashboard after deployment. The local engine benchmark does not replace load and memory verification on the deployed service.

## Live Render URL

Pending deployment: ____________________
