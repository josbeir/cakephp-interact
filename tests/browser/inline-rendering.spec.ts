import { expect, test } from './fixtures';
import { islandId, targetsIsland } from './requests';

test('inline votes disable both choices during a request and morph the accepted boolean', async ({
  page,
}) => {
  await page.goto('/playground');
  const vote = page.getByRole('region', { name: 'Quick vote' });
  const owner = await islandId(vote);
  const yes = vote.getByRole('button', { name: 'Yes' });
  const no = vote.getByRole('button', { name: 'No' });
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/_interact/update', async (route) => {
    if (targetsIsland(route.request(), owner)) await held;
    await route.continue();
  });
  await yes.click();
  try {
    await expect(yes).toBeDisabled();
    await expect(no).toBeDisabled();
    await expect(vote.getByText('Updating…')).toBeVisible();
  } finally {
    release();
  }
  await expect(vote.getByRole('status')).toHaveText('You chose yes.');
  await expect(yes).toHaveAttribute('aria-pressed', 'true');
  await no.click();
  await expect(vote.getByRole('status')).toHaveText('You chose no.');
  await expect(no).toHaveAttribute('aria-pressed', 'true');
  await expect(yes).toHaveAttribute('aria-pressed', 'false');
  await expect(vote.getByText('Updating…')).toBeHidden();
});

for (const installation of ['standalone', 'application'] as const) {
  test(`${installation} Alpine preserves literal values through HTML and FormHelper`, async ({
    page,
  }) => {
    if (installation === 'application') {
      await page.route('**/interact/js/runtime.js', (route) =>
        route.fulfill({
          path: 'tests/test_app/webroot/js/configuration.js',
          contentType: 'text/javascript',
        }),
      );
    }
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/demo/form-fixtures');
    const region = page.getByRole('region', { name: 'Expression encoding' });
    await expect(region.locator('em')).toHaveCount(0);
    await region.getByRole('button', { name: 'Inline expression' }).click();
    await expect(region.getByRole('status')).toHaveText('1');
    await region.getByRole('button', { name: 'Helper expression' }).click();
    await expect(region.getByRole('status')).toHaveText('2');
    await expect(region.locator('em')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
