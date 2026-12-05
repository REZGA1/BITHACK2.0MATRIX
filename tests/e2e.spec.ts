import { expect, test } from '@playwright/test';

async function signIn(page: import('@playwright/test').Page, identifier: string, password: string) {
  await page.goto('/connexion');
  await page.getByLabel('Matricule ou adresse e-mail').fill(identifier);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

test('un étudiant consulte son tableau de bord, son emploi du temps et ses notes PROGRES', async ({
  page,
}) => {
  await signIn(page, '12345', 'Lina');
  await page.waitForURL('**/app/tableau-de-bord');

  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();
  await expect(page.getByText('Matricule 12345')).toBeVisible();

  await page.getByRole('link', { name: 'Emploi du temps', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Emploi du temps de mon groupe' })).toBeVisible();
  await expect(page.getByText('L3 Informatique A').first()).toBeVisible();

  await page.getByRole('link', { name: 'Notes PROGRES' }).click();
  await expect(page.getByText('lecture seule', { exact: false })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
});

test('un enseignant accède aux feuilles de présence', async ({ page }) => {
  await signIn(page, 'teacher.info@demo.test', 'Yacine');
  await page.waitForURL('**/app/emploi-du-temps');

  await page.getByRole('link', { name: 'Feuilles de présence' }).click();
  await expect(page.getByRole('heading', { name: 'Feuilles de présence' })).toBeVisible();
  await expect(page.getByText('Mes séances')).toBeVisible();

  await page.getByRole('link', { name: 'Mes préférences' }).click();
  await expect(page.getByRole('heading', { name: 'Mes préférences pédagogiques' })).toBeVisible();
});

test('un chef de département accède à l’administration et à la création de séance', async ({
  page,
}) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/tableau-de-bord-departement');
  await expect(page.getByRole('heading', { name: 'Tableau de bord du département' })).toBeVisible();

  await page.getByRole('link', { name: 'Administration' }).click();
  await expect(page.getByRole('heading', { name: 'Gestion des comptes' })).toBeVisible();

  await page.getByRole('link', { name: 'Emploi du temps' }).click();
  await page.getByRole('button', { name: 'Nouvelle séance' }).click();
  await expect(page.getByRole('heading', { name: 'Nouvelle séance' })).toBeVisible();
});
