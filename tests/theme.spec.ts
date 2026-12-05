import { expect, test } from '@playwright/test';

// The 3-state theme is UI-only (pui.theme in localStorage); this checks the
// login page, which is rendered before any authenticated layout.
test('le thème clair, sombre et système est appliqué et mémorisé', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/connexion');

  const html = page.locator('html');
  const toggle = page.locator('select[name="theme"]').filter({ visible: true });
  await expect(html).not.toHaveClass(/dark/);

  await toggle.selectOption('dark');
  await expect(html).toHaveClass(/dark/);
  // The dark theme is a true neutral black, not a blue-tinted surface.
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe('rgb(0, 0, 0)');
  expect(await page.evaluate(() => localStorage.getItem('pui.theme'))).toBe('dark');

  await page.reload();
  await expect(html).toHaveClass(/dark/);
  expect(await page.evaluate(() => localStorage.getItem('pui.theme'))).toBe('dark');

  await page.locator('select[name="theme"]').filter({ visible: true }).selectOption('light');
  await expect(html).not.toHaveClass(/dark/);

  await page.locator('select[name="theme"]').filter({ visible: true }).selectOption('system');
  await expect(html).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
});
