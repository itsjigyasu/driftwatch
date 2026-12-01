const FIXTURE = 'https://driftwatch.invalid/fixture';
const cssString = (value) => '"' + [...value].map((char) => '\\' + char.codePointAt(0).toString(16) + ' ').join('') + '"';

function locatorFor(page, spec) {
  const scope = spec.scope ? page.locator('form[id=' + cssString(spec.scope) + ']') : page;
  if (spec.by === 'testid') return scope.getByTestId(spec.value);
  if (spec.by === 'role') return scope.getByRole('button', { name: spec.value, exact: true });
  if (spec.by === 'text') return scope.locator('button').and(scope.getByText(spec.value, { exact: true }));
  if (spec.by === 'tag') return scope.locator(spec.value);
  if (spec.by === 'position') return scope.locator(spec.value).nth(spec.index);
  return scope.locator('[' + spec.by + '=' + cssString(spec.value) + ']');
}

export async function browserVerifier({ baseline, html, selector }) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    async function verify(source, spec) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        let served = false;
        await context.route('**/*', async (route) => {
          const request = route.request();
          if (served || !request.isNavigationRequest() || request.url() !== FIXTURE) return route.abort();
          served = true;
          await route.fulfill({
            contentType: 'text/html; charset=utf-8',
            headers: {
              'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-same-origin allow-scripts",
              'X-Content-Type-Options': 'nosniff',
            },
            body: source,
          });
        });
        await page.goto(FIXTURE, { timeout: 5000, waitUntil: 'domcontentloaded' });
        // Install the trusted fixture harness through Playwright, outside document scripts.
        // Only an actual click on the expected target can populate the observed action.
        await page.evaluate((targetId) => {
          const outcome = document.createElement('output');
          outcome.setAttribute('data-driftwatch-outcome', '');
          document.querySelectorAll('[data-driftwatch-outcome]').forEach((node) => node.removeAttribute('data-driftwatch-outcome'));
          document.body.append(outcome);
          document.addEventListener('click', (event) => {
            const target = event.target.closest('[data-target]');
            if (event.isTrusted && target?.getAttribute('data-target') === targetId) {
              outcome.textContent = target.getAttribute('data-action') ?? '';
            }
          });
          document.documentElement.dataset.driftwatchReady = 'true';
        }, baseline.targetId);
        await page.locator('html[data-driftwatch-ready="true"]').waitFor({ timeout: 5000 });
        const locator = locatorFor(page, spec);
        if (await locator.count() !== 1 || await locator.getAttribute('data-target') !== baseline.targetId) return false;
        await locator.click({ timeout: 5000 });
        return await page.locator('[data-driftwatch-outcome]').textContent() === baseline.actionExpectation.text;
      } finally {
        await context.close();
      }
    }

    const control = await verify(baseline.html, baseline.locator);
    const mutation = await verify(html, baseline.locator);
    const repair = selector ? await verify(baseline.html, selector) && await verify(html, selector) : undefined;
    return { control, mutation, repair };
  } finally {
    await browser.close();
  }
}
