import { expect, test } from '@playwright/test';

test('the language selector switches between French, English and Arabic', async ({ page }) => {
  await page.goto('/connexion');

  // French is the default and the document is LTR.
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(
    page.getByText(
      'Accédez à votre espace pédagogique avec votre matricule étudiant ou votre adresse e-mail.',
      { exact: true },
    ),
  ).toBeVisible();

  // English.
  await page.locator('select[name="language"]').filter({ visible: true }).selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(
    page.getByText(
      'Access your academic space with your student registration number or your email address.',
      { exact: true },
    ),
  ).toBeVisible();

  // Arabic, with RTL.
  await page.locator('select[name="language"]').filter({ visible: true }).selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(
    page.getByText('ادخل إلى فضائك البيداغوجي برقم التسجيل أو بالبريد الإلكتروني.', {
      exact: true,
    }),
  ).toBeVisible();

  // The preference survives a reload.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('the authenticated student shell translates and stays inside 360px in Arabic', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/connexion');
  await page.getByLabel('Matricule ou adresse e-mail').fill('12345');
  await page.locator('#password').fill('Lina');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/app/tableau-de-bord');

  await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  await page.locator('select[name="language"]').filter({ visible: true }).selectOption('ar');
  await page.getByRole('button', { name: 'إغلاق القائمة' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByText('لوحة التحكم').first()).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
});
