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

async function openNav(page: import('@playwright/test').Page, name: string) {
  const trigger = page.getByRole('button', { name, exact: true });
  if ((await trigger.count()) > 0) {
    await trigger.click();
  }
}

test('un étudiant consulte son tableau de bord, son emploi du temps et ses notes PROGRES', async ({
  page,
}) => {
  await signIn(page, '12345', 'Lina');
  await page.waitForURL('**/app/tableau-de-bord');

  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();
  await expect(page.getByText('Matricule', { exact: true })).toBeVisible();
  await expect(page.getByText('12345', { exact: true }).first()).toBeVisible();

  await openNav(page, 'Scolarité');
  await page.getByRole('link', { name: 'Emploi du temps' }).first().click();
  await expect(page.getByRole('heading', { name: 'Emploi du temps de mon groupe' })).toBeVisible();
  await expect(page.getByText('L3 Informatique A').first()).toBeVisible();
  await expect(page.getByText('Remplaçant : Nadia Cherif').first()).toBeVisible();

  await openNav(page, 'Scolarité');
  await page.getByRole('link', { name: 'Notes PROGRES' }).click();
  await expect(page.getByText('lecture seule', { exact: false })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();

  await openNav(page, 'Compte');
  await page.locator('header').getByRole('link', { name: 'Profil' }).click();
  await expect(page.getByText('gérée par l’administration', { exact: false })).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test('un étudiant consulte ses examens, choisit sa séance de dette et exporte son iCal', async ({
  page,
}) => {
  await signIn(page, '12346', 'Yasmine');
  await page.waitForURL('**/app/tableau-de-bord');

  await openNav(page, 'Scolarité');
  await page.getByRole('link', { name: 'Examens (EMD)' }).click();
  await expect(page.getByRole('heading', { name: 'Planning des examens (EMD)' })).toBeVisible();
  await expect(page.getByText('B12').first()).toBeVisible();

  await openNav(page, 'Scolarité');
  await page.getByRole('link', { name: 'Mes dettes' }).click();
  await expect(page.getByRole('heading', { name: 'Mes dettes académiques' })).toBeVisible();
  await expect(page.getByText('L3 Informatique B').first()).toBeVisible();
  const chooseSession = page.getByRole('button', { name: 'Choisir cette séance' }).first();
  if ((await chooseSession.count()) > 0) {
    await chooseSession.click();
  }
  await expect(page.getByText('Séance choisie').first()).toBeVisible();

  await openNav(page, 'Scolarité');
  await page.getByRole('link', { name: 'Emploi du temps' }).first().click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter iCal' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('emploi-du-temps.ics');
});

test('un étudiant consulte et vérifie une décision officielle depuis ses justificatifs', async ({
  page,
}) => {
  await signIn(page, '12349', 'Anis');
  await page.waitForURL('**/app/tableau-de-bord');

  await openNav(page, 'Assiduité');
  await page.getByRole('link', { name: 'Mes justificatifs' }).click();
  await expect(page.getByRole('heading', { name: 'Décisions officielles' })).toBeVisible();
  await expect(page.getByText('R2-2026-EXC-0042')).toBeVisible();

  await page.getByLabel('Code de vérification').fill('R2V-EXC-0042-2026');
  await page.getByRole('button', { name: 'Vérifier' }).click();
  await expect(page.getByText('Document valide.', { exact: false })).toBeVisible();
});

test('un enseignant accède aux feuilles de présence', async ({ page }) => {
  await signIn(page, 'teacher.info@demo.test', 'Yacine');
  await page.waitForURL('**/app/emploi-du-temps');

  await openNav(page, 'Classes');
  await page.getByRole('link', { name: 'Feuilles de présence' }).click();
  await expect(page.getByRole('heading', { name: 'Feuilles de présence' })).toBeVisible();
  await expect(page.getByText('Mes séances')).toBeVisible();
});

test('un chef de département accède à l’administration et à la création de séance', async ({
  page,
}) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/pilotage');

  await openNav(page, 'Ressources');
  await page.getByRole('link', { name: 'Administration' }).click();
  await expect(page.getByRole('heading', { name: 'Gestion des comptes' })).toBeVisible();

  await openNav(page, 'Planification');
  await page.getByRole('link', { name: 'Emploi du temps' }).click();
  await page.getByRole('button', { name: 'Nouvelle séance' }).click();
  await expect(page.getByRole('heading', { name: 'Nouvelle séance' })).toBeVisible();
  // The department head sets the session times freely instead of a fixed slot.
  await expect(page.getByLabel('Heure de début')).toBeVisible();
  await expect(page.getByLabel('Heure de fin')).toBeVisible();
});

test('un chef ouvre les vœux et charges puis les éditions', async ({ page }) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/pilotage');

  await openNav(page, 'Vœux et charges');
  await page.getByRole('link', { name: 'Vœux et charges' }).click();
  await page.waitForURL('**/app/voeux');
  await expect(page.getByRole('heading', { name: 'Vœux et charges' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Couverture des besoins (V-04)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Enseignants du département' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Proposer une affectation' })).toBeVisible();

  await openNav(page, 'Ressources');
  await page.getByRole('link', { name: 'Éditions' }).click();
  await page.waitForURL('**/app/editions');
  await expect(page.getByRole('heading', { name: 'Éditions', exact: true })).toBeVisible();
  await expect(page.getByText('EDT par spécialité (D-01)')).toBeVisible();
  await expect(page.getByText('Plan d’occupation (D-04)')).toBeVisible();
});

test('un chef voit l’effectif et les salles disponibles pour une séance', async ({ page }) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/pilotage');

  await openNav(page, 'Planification');
  await page.getByRole('link', { name: 'Emploi du temps' }).click();
  await page.getByRole('button', { name: 'Nouvelle séance' }).click();
  await page.locator('#session-course').selectOption('demo-course-inf301');
  await page.locator('#session-group').selectOption('demo-group-l3a');

  await expect(page.getByText('Salles disponibles')).toBeVisible();
  await expect(page.getByText('Le comptage inclut les étudiants endettés')).toBeVisible();
  await expect(page.getByRole('button', { name: /A101/ })).toBeVisible();
});

test('un chef programme un EMD depuis l’écran dédié', async ({ page }) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/pilotage');

  await openNav(page, 'Planification');
  await page.getByRole('link', { name: 'Programmation EMD' }).click();
  await page.waitForURL('**/app/examens-admin');
  await expect(page.getByRole('heading', { name: 'Programmation des EMD' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer l’EMD' })).toBeVisible();
  await expect(page.getByText('Salles').first()).toBeVisible();
});

test('un enseignant consulte son enseignement, sa charge et ses absences', async ({ page }) => {
  await signIn(page, 'teacher.info@demo.test', 'Yacine');
  await page.waitForURL('**/app/emploi-du-temps');

  await page.getByRole('link', { name: 'Enseignement' }).click();
  await page.waitForURL('**/app/enseignement');
  await expect(page.getByRole('heading', { name: 'Mon enseignement' })).toBeVisible();
  await expect(page.getByText('Charge horaire (RG-15)')).toBeVisible();
  await expect(page.getByRole('link', { name: 'PDF charge' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'PDF charge' })).toBeVisible();

  await openNav(page, 'Classes');
  await page.getByRole('link', { name: 'Mes absences' }).click();
  await page.waitForURL('**/app/mes-absences-enseignant');
  await expect(page.getByRole('heading', { name: 'Mes absences', exact: true })).toBeVisible();
  await expect(page.getByText('Historique de mes absences')).toBeVisible();
  await expect(page.getByText('INF301').first()).toBeVisible();
});

test('un étudiant enregistre une adresse e-mail de notification', async ({ page }) => {
  await signIn(page, '12345', 'Lina');
  await page.waitForURL('**/app/tableau-de-bord');

  await page.locator('header').getByRole('link', { name: 'Notifications' }).click();
  await page.waitForURL('**/app/notifications');
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();

  const address = page.getByLabel('Adresse e-mail de réception');
  await address.fill('lina.e2e@example.test');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Préférences enregistrées.')).toBeVisible();

  // The opt-in checkbox must work even when the server has no Resend key.
  // The state only flips after the PUT resolves, so click then wait.
  const emailToggle = page.getByLabel('Recevoir les notifications par e-mail');
  await expect(emailToggle).toBeEnabled();
  if (await emailToggle.isChecked()) {
    await emailToggle.click();
    await expect(emailToggle).not.toBeChecked();
  }
  await emailToggle.click();
  await expect(emailToggle).toBeChecked();

  await page.reload();
  await expect(page.getByLabel('Adresse e-mail de réception')).toHaveValue('lina.e2e@example.test');
  await expect(page.getByLabel('Recevoir les notifications par e-mail')).toBeChecked();

  // Leave the seeded demo account without a test address.
  await page.getByLabel('Recevoir les notifications par e-mail').click();
  await expect(page.getByLabel('Recevoir les notifications par e-mail')).not.toBeChecked();
  await page.getByLabel('Adresse e-mail de réception').fill('');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Préférences enregistrées.')).toBeVisible();
});

test('le shell étudiant est utilisable au clavier', async ({ page }) => {
  await signIn(page, '12345', 'Lina');
  await page.waitForURL('**/app/tableau-de-bord');

  const notifications = page.locator('header').getByRole('link', { name: 'Notifications' });
  await expect(notifications).toBeVisible();
  await notifications.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/app/notifications');
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();

  const address = page.getByLabel('Adresse e-mail de réception');
  await address.focus();
  await expect(address).toBeFocused();
});

test('le rectorat gère le calendrier universitaire', async ({ page }) => {
  await signIn(page, 'rectorat@demo.test', 'Rectorat');
  await page.waitForURL('**/app/calendrier');
  await expect(page.getByRole('heading', { name: 'Calendrier universitaire' })).toBeVisible();

  await page.getByLabel('Libellé').fill('Journée E2E');
  await page.getByLabel('Type').selectOption('HOLIDAY');
  await page.getByLabel('Début').fill('2027-01-20');
  await page.getByLabel('Fin').fill('2027-01-20');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByText('Entrée ajoutée.')).toBeVisible();

  const row = page.getByRole('row', { name: /Journée E2E/ });
  await expect(row).toBeVisible();
  page.on('dialog', (dialog) => void dialog.accept());
  await row.getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByText('Entrée supprimée.')).toBeVisible();
});

test('le personnel ATS consulte l’EDT, le calendrier, les EMD et l’occupation des salles', async ({
  page,
}) => {
  await signIn(page, 'staff.info@demo.test', 'Sara');
  await page.waitForURL('**/app/emploi-du-temps');

  await expect(
    page.getByRole('heading', { name: 'Emploi du temps — support logistique' }),
  ).toBeVisible();
  await expect(page.getByLabel('Filtrer par spécialité')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Télécharger l’EDT (PDF)' })).toBeVisible();

  await page.getByRole('link', { name: 'Calendrier' }).click();
  await expect(page.getByRole('heading', { name: 'Calendrier universitaire' })).toBeVisible();
  await expect(page.getByText('Entrées du calendrier')).toBeVisible();
  await expect(page.getByText('Ajouter une entrée')).toHaveCount(0);

  await openNav(page, 'Logistique');
  await page.getByRole('link', { name: 'Planning EMD' }).click();
  await expect(page.getByRole('heading', { name: 'Planning des EMD' })).toBeVisible();
  await expect(page.getByText('Surveillants')).toBeVisible();
  await expect(page.getByText('B12').first()).toBeVisible();

  await page.getByRole('link', { name: 'Salles' }).click();
  await expect(page.getByRole('heading', { name: 'Salles et occupation' })).toBeVisible();
  await expect(page.getByText('Plan d’occupation de la salle')).toBeVisible();
  await expect(page.getByText('Créneaux occupés', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Taux', { exact: false }).first()).toBeVisible();
});

test('un chef consulte le pilotage et la liste au-delà du seuil', async ({ page }) => {
  await signIn(page, 'chef.info@demo.test', 'Amel');
  await page.waitForURL('**/app/pilotage');
  await expect(page.getByRole('heading', { name: 'Pilotage pédagogique' })).toBeVisible();
  await expect(page.getByText('Étudiants au-delà du seuil')).toBeVisible();
  await expect(page.getByText('Lina Bouzid').first()).toBeVisible();
  await expect(page.getByText('INF302').first()).toBeVisible();
});

test('le rectorat consulte le tableau de bord global', async ({ page }) => {
  await signIn(page, 'rectorat@demo.test', 'Rectorat');
  await page.waitForURL('**/app/calendrier');
  await page.getByRole('link', { name: 'Pilotage' }).click();
  await page.waitForURL('**/app/pilotage');
  await expect(page.getByRole('heading', { name: 'Pilotage pédagogique' })).toBeVisible();
  await expect(page.getByText('Départements', { exact: true })).toBeVisible();
  await expect(page.getByText('Informatique').first()).toBeVisible();
  await expect(page.getByText('Mathématiques').first()).toBeVisible();
});
