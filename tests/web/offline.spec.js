// The offline worker (sw.js): after one visit the app opens with no connection.
const { test, expect } = require('./helpers');

test.use({ serviceWorkers: 'allow' });

test('opens from the stored copy when offline', async ({ page, context }) => {
  await page.goto('index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();   // the page is now controlled by the worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#vRadio')).toBeVisible();
  await expect(page.locator('#presets .pre')).toHaveCount(8);
  await context.setOffline(false);
});
