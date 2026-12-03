import { expect, test } from '@playwright/test';

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/app/emploi-du-temps');
}

test('un étudiant consulte son emploi du temps et ses notes PROGRES en lecture seule', async ({
  page,
}) => {
  await signIn(page, 'student@demo.test', 'Demo1234!');

  await expect(page.getByRole('heading', { name: 'Emploi du temps de mon groupe' })).toBeVisible();
  await expect(page.getByText('L3 Informatique A').first()).toBeVisible();

  await page.getByRole('link', { name: 'Notes PROGRES' }).click();
  await expect(page.getByText('lecture seule', { exact: false })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
});

test('un enseignant accède aux feuilles de présence', async ({ page }) => {
  await signIn(page, 'teacher.info@demo.test', 'Demo1234!');

  await page.getByRole('link', { name: 'Feuilles de présence' }).click();
  await expect(page.getByRole('heading', { name: 'Feuilles de présence' })).toBeVisible();
  await expect(page.getByText('Mes séances')).toBeVisible();
});

test('un chef de département accède à l’administration et à la création de séance', async ({
  page,
}) => {
  await signIn(page, 'chef.info@demo.test', 'Demo1234!');

  await page.getByRole('link', { name: 'Administration' }).click();
  await expect(page.getByRole('heading', { name: 'Gestion des comptes' })).toBeVisible();

  await page.getByRole('link', { name: 'Emploi du temps' }).click();
  await page.getByRole('button', { name: 'Nouvelle séance' }).click();
  await expect(page.getByRole('heading', { name: 'Nouvelle séance' })).toBeVisible();
});
