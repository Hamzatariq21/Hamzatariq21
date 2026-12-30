import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page) {
  await page.goto('/players');
  await expect(page).toHaveURL(/login/);
  await page.getByLabel('Password').fill('test-password');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Every player, every number' })).toBeVisible();
}
const names = (page: Page) => page.locator('.players tbody .name').allTextContents();

test('needs a password, and the job route needs its secret', async ({ page, request }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button').click();
  await expect(page.locator('#login-error')).toHaveText(/not right/);
  expect((await request.post('/api/cron/refresh')).status()).toBe(401);
  expect((await request.post('/api/cron/refresh', { headers: { authorization: 'Bearer nope' } })).status()).toBe(401);
});

test('search, filter, sort and show more', async ({ page }) => {
  await signIn(page);
  await expect(page.locator('.updated, .warning')).toBeVisible();
  await expect(page.locator('.players tbody tr')).toHaveCount(20);
  await page.getByRole('button', { name: 'Show 20 more' }).click();
  await expect(page.locator('.players tbody tr')).toHaveCount(40);
  await page.getByRole('searchbox').fill('haal');
  expect(await names(page)).toEqual(['Haaland']);
  await page.getByRole('searchbox').fill('zzzz');
  await expect(page.getByText('No players match')).toBeVisible();
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button', { name: 'Keepers' }).click();
  await expect(page.locator('.players tbody tr').first()).toContainText('GKP');
  await page.getByRole('columnheader', { name: 'Price' }).getByRole('button').click();
  await expect(page.getByRole('columnheader', { name: 'Price' })).toHaveAttribute('aria-sort', 'descending');
});

test('compares players using only the keyboard', async ({ page }) => {
  await signIn(page);
  for (const i of [0, 1]) { await page.locator('.star').nth(i).focus(); await page.keyboard.press('Space'); }
  await expect(page.getByRole('heading', { name: 'Compare' })).toBeVisible();
  await expect(page.locator('.compare thead th')).toHaveCount(2);
});

test('CSV has every filtered row, not just those on screen', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Forwards' }).click();
  const count = Number((await page.locator('.count').textContent())!.match(/\d+/)![0]);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  expect(readFileSync(await file.path(), 'utf8').trim().split('\r\n')).toHaveLength(count + 1);
});

test('no sideways page scrolling at 390px in any view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await expect(page.locator('.nav-phone')).toBeVisible();
  for (const view of ['Overview', 'Attack', 'Defence and value', 'Goals vs xG']) {
    await page.getByRole('button', { name: view }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), view).toBeLessThanOrEqual(390);
  }
});
