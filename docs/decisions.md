# Décisions techniques — R2 Pédagogie

## Périmètre du MVP

Le prototype couvre trois problèmes du brief :

1. les conflits d’emploi du temps ;
2. les feuilles de présence papier ;
3. les supports de cours dispersés.

Le workflow de validation N1 → N2 → N3 est volontairement hors MVP. Le PUI le portera au niveau
supérieur ; le module R2 se concentre sur les données pédagogiques et l’usage quotidien des trois
profils.

## Séances datées plutôt que récurrence

Chaque séance est une ligne datée avec un début et une fin. Aucun moteur de récurrence n’est stocké.
Ce choix simplifie la détection de conflits et associe directement une feuille de présence à une
séance. Une aide « répéter sur plusieurs semaines » pourra générer plusieurs séances côté client si
le besoin apparaît.

## Fuseau horaire

Les dates sont stockées en `timestamptz` (UTC) et affichées dans le fuseau du navigateur. Le serveur
de démonstration et le campus sont configurés sur `Africa/Algiers`. Cette approche évite les
ambiguïtés entre l’heure de saisie et l’heure d’affichage.

## Conflits garantis par PostgreSQL

Le service vérifie les chevauchements pour produire un message lisible, mais la garantie finale est
une contrainte d’exclusion PostgreSQL :

```sql
EXCLUDE USING gist (teacher_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
```

La même contrainte existe pour `room_id` et `group_id`. Les séances annulées sont exclues de la
contrainte. L’extension `btree_gist` est créée par la migration.

## Versionnement des supports

Un support est rattaché à un cours et à un groupe cible. Chaque upload crée une version immuable
(`v1`, `v2`, …) ; les anciennes versions restent téléchargables. Les binaires restent dans le bucket
privé `uploads`, seules les métadonnées sont en PostgreSQL.

L’upload se fait en deux étapes pour éviter une dépendance multipart :

1. `POST /api/materials` crée les métadonnées ;
2. `POST /api/materials/:id/versions` envoie le fichier brut.

Le téléchargement passe par l’API authentifiée, qui vérifie l’appartenance au groupe, le département
ou l’affectation d’enseignement avant de lire l’objet S3.

## Notes PROGRES en lecture seule

Le module ne contient aucune route d’écriture de notes. Sans API PROGRES disponible pendant le
hackathon, un miroir `progress_grade` est alimenté par le seed avec des données synthétiques. Il est
affiché avec un bandeau explicite. En production, seul un import depuis PROGRES doit alimenter ce
miroir.

## Comptes étudiants sans inscription publique

Better Auth conserve la gestion des mots de passe, des sessions et des cookies, mais
`emailAndPassword.disableSignUp` est activé. L’administration provisionne les comptes ; le seed joue
ce rôle pour la démonstration. Chaque étudiant possède un matricule unique stocké en `text` (zéros
initiaux préservés) et un mot de passe initial hashé par Better Auth.

Better Auth identifie un compte par e-mail. Le matricule est donc associé côté provisionnement à un
alias interne `matricule@students.local`. L’écran de connexion accepte un matricule ou une adresse
e-mail et effectue cette correspondance ; aucun endpoint d’inscription n’est créé. L’utilisateur ne
voit jamais cet alias comme un secret.

## Emploi du temps publié

Un étudiant ne lit que les séances `is_published = true` de son groupe. Le groupe est toujours relu
depuis la session serveur. Les séances créées sont des brouillons ; le Chef ou le Doyen les publie.
La publication et la modification d’une séance publiée génèrent des notifications in-app.

## Taux d’absence et justificatifs

Le PDF ne définit pas le traitement mathématique des absences justifiées. La règle retenue reste
cohérente avec le modèle existant, où `EXCUSED` est un statut distinct : le taux d’absence est
`absences non justifiées / séances enregistrées`, calculé par module et globalement. Un justificatif
`ACCEPTED` est exclu ; `PENDING` et `REJECTED` restent comptés. Le taux est recalculé après chaque
décision N1. Cette règle est affichée dans l’interface et documentée ici pour ne pas être implicite.

Aucun délai de soumission n’est imposé : le PDF de référence ne mentionne pas de règle de trois
jours.

Le seuil est porté par le module (`course.absence_threshold`, modifiable dans l’administration). Une
alerte unique par étudiant/module est créée lorsque le taux dépasse le seuil, avec une notification
pour l’étudiant et le Chef de département. Un justificatif accepté peut faire baisser le taux, mais
l’alerte historique n’est pas supprimée.

## Pointage QR

Chaque session peut porter un jeton QR aléatoire valable deux minutes. Le QR ne contient que ce
jeton. Au scan, le serveur déduit l’étudiant de la session authentifiée, vérifie l’expiration et
l’appartenance au groupe, puis écrit `PRESENT` avec le mode `QR` et l’horodatage. Le navigateur
utilise `@zxing/browser` pour la caméra ; un champ de saisie manuelle reste disponible en secours.

## Rôles et hiérarchie

- `DOYEN` : unique, autorité de création/modification des rôles.
- `CHEF_DE_DEPARTEMENT` : un actif par département, créé par le Doyen.
- `STAFF` : créé par le Doyen ou son supérieur direct ; permissions modifiables par ce supérieur.
- `TEACHER` : compte provisionné par l’administration, activation par le Doyen.
- `STUDENT` : compte provisionné par l’administration avec un matricule unique, affectation au
  groupe et à la spécialité/niveau/section.

Les identifiants de département, groupe et rôle sont relus depuis la session serveur ; le client ne
peut pas les utiliser pour élargir son périmètre.

## Frontend

- Client Axios central dans `frontend/src/lib/api.ts`.
- React Router pour les routes `/connexion` et `/app/*`.
- Better Auth reste utilisé pour la connexion, la session et la déconnexion.
- Aucun jeton de session n’est stocké dans `localStorage` ou `sessionStorage`.

## Tests

Playwright couvre les routes API critiques et un parcours navigateur par profil. Les tests API sont
principalement en lecture ; le test de conflit échoue volontairement sans écrire de séance. Le test
de présence ne modifie pas les statuts existants.

La base de test dédiée exigée par `AGENTS.md` reste à créer. En attendant, les tests doivent être
lancés sur la base de développement seedée, avec des identifiants de démonstration stables.

## Internationalisation (FR / EN / AR)

Le projet n’utilisait aucune bibliothèque i18n. Une couche React légère a été ajoutée
(`frontend/src/i18n`) : dictionnaires typés FR/EN/AR, contexte `useI18n()`, interpolation
`{paramètre}`, persistance de la seule préférence de langue (`localStorage: pui.lang`) et mise à jour
de `document.documentElement.lang` / `dir`. L’arabe bascule toute l’interface en RTL. Les dates,
nombres et tailles de fichiers utilisent `Intl` avec la locale active. Aucun jeton ni donnée
sensible n’est stocké côté navigateur.

## Identité visuelle

L’interface utilise la palette **Academic Blue** (`#1B365D` principal, `#1E40AF` secondaire) et le
logo officiel de l’Université Badji Mokhtar – Annaba. Le fichier fourni est
`Badji_Mokhtar_-_Annaba_University_Logo.png` (PNG 1280×1280), copié dans
`frontend/public/logo.png` ; il est affiché avec `object-contain` pour ne jamais être déformé.

## Audit Student MVP

- L’inscription publique reste désactivée. Le Doyen peut désormais provisionner un étudiant
  (matricule unique + groupe, alias `matricule@students.local`, mot de passe initial = prénom) ou un
  enseignant (e-mail + département).
- Les modules « inscrits » et les absences d’un étudiant sont dérivés uniquement des séances
  **publiées et non annulées**. Les brouillons et séances annulées ne donnent accès ni aux supports
  ni aux statistiques étudiantes.
- Les étudiants ne peuvent pas lire le catalogue des cours/salles (`403`).
- Une séance **publiée est verrouillée** : toute modification ou suppression renvoie
  `409 SESSION_PUBLISHED`. Le workflow de remplacement/rattrapage (bonus E-08/W4) n’est pas
  implémenté, conformément au périmètre MVP.
- Le seuil d’absence d’un cours est modifiable après création via `PATCH /api/courses/:id`.
- Les alertes de seuil sont ré-armées lorsque le taux repasse sous le seuil, afin qu’un nouveau
  dépassement notifie à nouveau.
- Le taux d’absence reste calculé à la lecture : `(absences - justificatifs acceptés) / séances`.
  Un justificatif accepté est donc exclu du taux ; en attente ou refusé, il reste compté. Le PDF ne
  définit pas complètement ce traitement : la règle ci-dessus est celle du projet et est affichée
  dans l’interface.

## Déploiement

- Un seul projet Vercel en mode **Services** : `frontend` (Vite, public sur `/`) et `backend`
  (Express, public sur `/api/*` et `/health`). Frontend et API partagent donc la même origine.
- Aucune liaison de service (_binding_) : le navigateur appelle l’API via le chemin public `/api`.
- Conséquence : pas de CORS, cookie de session first-party, et `BETTER_AUTH_URL` / `WEB_ORIGIN`
  doivent pointer vers le domaine public.
- Les migrations et le seed restent exécutés localement contre Neon ; Vercel ne les lance pas.
- `engines.node` est `24.x` (Vercel ne fournit que des majeures) ; `.nvmrc` garde la version exacte
  `24.23.0` pour l’équipe.
