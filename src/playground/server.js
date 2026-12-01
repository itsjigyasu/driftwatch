import express from 'express';
import { fileURLToPath } from 'node:url';
import { InputError, run } from '../engine/run.js';

const app = express();
app.disable('x-powered-by');
app.set('json escape', true);
app.use((_request, response, next) => {
  response.set({
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'X-Content-Type-Options': 'nosniff',
  });
  next();
});
app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));
app.use('/api', express.json({ limit: '2kb' }));
let active = 0;

app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
for (const command of ['check', 'heal']) {
  app.post('/api/' + command, async (request, response) => {
    if (active >= 8) return response.status(503).json({ error: 'Playground is busy. Retry shortly.' });
    active += 1;
    try {
      const { kind, mutationId } = request.body ?? {};
      if (typeof kind !== 'string' || typeof mutationId !== 'string' ||
          Object.keys(request.body).some((key) => !['kind', 'mutationId'].includes(key))) {
        throw new InputError('Supply kind and mutationId only');
      }
      response.json(await run({ command, kind, mutationId }));
    } catch (error) {
      if (!(error instanceof InputError)) console.error(error);
      response.status(error instanceof InputError ? 400 : 500)
        .json({ error: error instanceof InputError ? error.message : 'Verification failed' });
    } finally {
      active -= 1;
    }
  });
}
app.use((error, _request, response, _next) => {
  const status = error.status === 413 ? 413 : 400;
  response.status(status).json({ error: status === 413 ? 'Request too large' : 'Invalid JSON request' });
});
const server = app.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('DriftWatch listening on ' + server.address().address + ':' + server.address().port));
