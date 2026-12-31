import { execFileSync } from 'node:child_process';
import { expect, test } from './fixtures';

const hasCursor =
  execFileSync(
    'php',
    [
      '-r',
      'require "vendor/autoload.php"; echo (int)class_exists(Cake\\Datasource\\Paging\\CursorPaginator::class);',
    ],
    { encoding: 'utf8' },
  ) === '1';

test('simple links change pages without reloading or counting rows', async ({
  page,
}) => {
  await page.goto('/search/previous-next?external=keep');
  const simple = page.getByRole('region', { name: 'Simple pagination' });
  const first = simple.getByRole('listitem').first();
  const documents: string[] = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest()) documents.push(request.url());
  });
  await expect(first).toContainText('#1 ');
  await simple.getByRole('link', { name: 'Next' }).click();
  await expect(first).toContainText('#6 ');
  await expect(page).toHaveURL(/simple_page=2/);
  await simple.getByRole('link', { name: 'Previous' }).click();
  await expect(first).toContainText('#1 ');
  await expect(page).toHaveURL(/previous-next\?external=keep$/);
  expect(documents).toEqual([]);
});

test('cursor links preserve sibling pages and support history, sorting and page size', async ({
  page,
}) => {
  test.skip(!hasCursor, 'Requires CakePHP 5.5 or later');
  await page.goto('/search/previous-next?simple_page=3');
  const feed = page.getByRole('region', { name: 'Cursor pagination' });
  const simple = page.getByRole('region', { name: 'Simple pagination' });
  const first = feed.getByRole('listitem').first();
  const next = feed.getByRole('link', { name: 'Next' });
  const documents: string[] = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest()) documents.push(request.url());
  });
  await next.click();
  await expect(first).toContainText('#6 ');
  await expect(page).toHaveURL(/feed_cursor=/);
  const second = page.url();
  await next.click();
  await expect(first).toContainText('#11 ');
  await page.goBack();
  await expect(first).toContainText('#6 ');
  await expect(page).toHaveURL(second);
  await page.goForward();
  await expect(first).toContainText('#11 ');
  await feed.getByRole('link', { name: 'Previous' }).click();
  await expect(first).toContainText('#6 ');
  await feed.getByLabel('Resources per page').selectOption('10');
  await expect(first).toContainText('#1 ');
  await expect(
    feed.getByRole('list', { name: 'Resources' }).getByRole('listitem'),
  ).toHaveCount(10);
  await expect(page).not.toHaveURL(/feed_cursor=/);
  await next.click();
  await expect(first).toContainText('#11 ');
  await feed.getByRole('link', { name: 'Sort by title' }).click();
  await expect(page).toHaveURL(/feed_sort=title/);
  await expect(page).not.toHaveURL(/feed_cursor=/);
  await expect(simple.getByRole('listitem').first()).toContainText('#11 ');
  await expect(page).toHaveURL(/simple_page=3/);
  expect(documents).toEqual([]);
  await page.goto(second);
  await expect(first).toContainText('#6 ');
});

test('history restores the same cursor with a different page size', async ({
  page,
}) => {
  test.skip(!hasCursor, 'Requires CakePHP 5.5 or later');
  await page.goto('/search/previous-next');
  const feed = page.getByRole('region', { name: 'Cursor pagination' });
  const rows = feed
    .getByRole('list', { name: 'Resources' })
    .getByRole('listitem');
  const next = feed.getByRole('link', { name: 'Next' });
  await next.click();
  await expect(rows.first()).toContainText('#6 ');
  await next.click();
  await expect(rows.first()).toContainText('#11 ');
  const fivePerPage = page.url();

  await feed.getByLabel('Resources per page').selectOption('10');
  await expect(rows.first()).toContainText('#1 ');
  await next.click();
  await expect(rows.first()).toContainText('#11 ');
  await expect(rows).toHaveCount(10);

  await page.evaluate(() => history.go(-2));
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText('#11 ');
  await expect(page).toHaveURL(fivePerPage);
});
