import { expect, test } from '@playwright/test';

async function signIn(page: import('@playwright/test').Page, identifier: string, password: string) {
  await page.goto('/connexion');
  const identifierField = page.getByLabel('Matricule ou adresse e-mail');
  const passwordField = page.locator('#password');
  const submit = page.getByRole('button', { name: 'Se connecter' });
  await identifierField.fill(identifier);
  await passwordField.fill(password);
  await submit.click();

  // The first request after a seed can race with the dev server restart.
  await page.waitForTimeout(700);
  if (
    await page
      .getByRole('alert')
      .isVisible()
      .catch(() => false)
  ) {
    await identifierField.fill(identifier);
    await passwordField.fill(password);
    await submit.click();
  }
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
  await expect(page.getByText('Remplaçant : Nadia Cherif').first()).toBeVisible();

  await page.getByRole('link', { name: 'Notes PROGRES' }).click();
  await expect(page.getByText('lecture seule', { exact: false })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();

  await page.getByRole('link', { name: 'Profil' }).click();
  await expect(page.getByText('gérée par l’administration', { exact: false })).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test('un étudiant consulte ses examens, choisit sa séance de dette et exporte son iCal', async ({
  page,
}) => {
  await signIn(page, '12346', 'Yasmine');
  await page.waitForURL('**/app/tableau-de-bord');

  await page.getByRole('link', { name: 'Examens (EMD)' }).click();
  await expect(page.getByRole('heading', { name: 'Planning des examens (EMD)' })).toBeVisible();
  await expect(page.getByText('B12').first()).toBeVisible();

  await page.getByRole('link', { name: 'Mes dettes' }).click();
  await expect(page.getByRole('heading', { name: 'Mes dettes académiques' })).toBeVisible();
  await expect(page.getByText('L3 Informatique B').first()).toBeVisible();
  const chooseSession = page.getByRole('button', { name: 'Choisir cette séance' }).first();
  if ((await chooseSession.count()) > 0) {
    await chooseSession.click();
  }
  await expect(page.getByText('Séance choisie').first()).toBeVisible();

  await page.getByRole('link', { name: 'Emploi du temps', exact: true }).first().click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter iCal' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('emploi-du-temps.ics');
});

test('un étudiant consulte et vérifie une décision officielle', async ({ page }) => {
  await signIn(page, '12349', 'Anis');
  await page.waitForURL('**/app/tableau-de-bord');

  await page.getByRole('link', { name: 'Décisions' }).click();
  await expect(page.getByRole('heading', { name: 'Décisions officielles' })).toBeVisible();
  await expect(page.getByText('R2-2026-EXC-0042')).toBeVisible();

  await page.getByLabel('Code de vérification').fill('R2V-EXC-0042-2026');
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.getByText('Document valide.', { exact: false })).toBeVisible();
});

test('un enseignant accède aux feuilles de présence', async ({ page }) => {
  await signIn(page, 'teacher.info@demo.test', 'Yacine');
  await page.waitForURL('**/app/emploi-du-temps');

  await page.getByRole('link', { name: 'Feuilles de présence' }).click();
  await expect(page.getByRole('heading', { name: 'Feuilles de présence' })).toBeVisible();
  await expect(page.getByText('Mes séances')).toBeVisible();
});

test('un chef de département accède à l’administration et à la création de séance', async ({
  page,
}) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/emploi-du-temps');

  await page.getByRole('link', { name: 'Administration' }).click();
  await expect(page.getByRole('heading', { name: 'Gestion des comptes' })).toBeVisible();

  await page.getByRole('link', { name: 'Emploi du temps' }).click();
  await page.getByRole('button', { name: 'Nouvelle séance' }).click();
  await expect(page.getByRole('heading', { name: 'Nouvelle séance' })).toBeVisible();
});
