function locatorFor(page, spec) {
  const scope = spec.scope ? page.locator('form[id=' + JSON.stringify(spec.scope) + ']') : page;
  if (spec.by === 'testid') return scope.getByTestId(spec.value);
  if (spec.by === 'role') return scope.getByRole('button', { name: spec.value, exact: true });
  if (spec.by === 'text') return scope.locator('button').and(scope.getByText(spec.value, { exact: true }));
  if (spec.by === 'tag') return scope.locator(spec.value);
  if (spec.by === 'position') return scope.locator(spec.value).nth(spec.index);
  return scope.locator('[' + spec.by + '=' + JSON.stringify(spec.value) + ']');
}

export async function browserVerifier({ baseline, html, selector }) {
  // Browser tooling is supplied by the invoking environment and is never loaded by Express.
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    async function verify(source, spec) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        await page.route('**/*', (route) => route.abort());
        await page.setContent(source, { timeout: 5000 });
        await page.locator('html[data-ready="true"]').waitFor({ timeout: 5000 });
        const locator = locatorFor(page, spec);
        if (await locator.count() !== 1 || await locator.getAttribute('data-target') !== baseline.targetId) return false;
        await locator.click({ timeout: 5000 });
        return await page.locator('#outcome').textContent() === baseline.actionExpectation.text;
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
