# BITHACK2.0MATRIX — PUI R2 Pédagogie

Prototype du guichet numérique de l’université pour la rubrique **R2 Pédagogie**. Il couvre trois
profils — étudiant, enseignant, chef de département — et remplace les emplois du temps affichés, les
feuilles de présence papier et l’envoi de supports de cours par e-mail.

## Fonctionnalités

- **Emploi du temps étudiant** : emploi du temps publié du groupe, vues semaine et semestre, type
  de séance, enseignant, salle, horaires et notifications de publication/modification. Détection
  des conflits enseignant / salle / groupe avec garantie en base de données.
- **Feuilles de présence numériques** : saisie par l’enseignant assigné, statistiques pour le Chef
  et le Doyen.
- **Pointage QR** : l’enseignant affiche un QR limité dans le temps ; l’étudiant le scanne depuis le
  site avec la caméra de son téléphone. Un QR expiré ou appartenant à un autre groupe est refusé.
- **Absences et justificatifs** : l’étudiant consulte ses absences, dépose un PDF ou une photo,
  suit le statut et le motif de refus. Le Chef de département (N1) accepte ou refuse.
- **Taux d’absence et seuils** : taux global et par module, seuil configurable puis modifiable dans
  l’administration, alerte étudiante et départementale lorsqu’il est dépassé, ré-armée après retour
  sous le seuil.
- **Supports de cours versionnés** : catégories (cours, TD, annales, bibliographie), upload de
  `v1`, `v2`, …, historique et téléchargement contrôlé par groupe, module et affectation
  d’enseignement. Fichiers dans le bucket privé `uploads`.
- **Notes PROGRES en lecture seule** : aucun formulaire ni route d’écriture. Le prototype affiche un
  miroir synthétique clairement identifié ; en production, l’import vient de PROGRES.
- **Comptes et rôles** : aucune inscription publique. Les comptes étudiants et enseignants sont
  provisionnés par l’administration ; l’étudiant se connecte avec son matricule.
- **Interface multilingue** : français, anglais et arabe (RTL), avec sélecteur de langue visible,
  persistance de la préférence et formatage des dates/nombres adapté.
- **Identité visuelle** : logo officiel de l’Université Badji Mokhtar – Annaba et palette
  **Academic Blue** (`#1B365D` / `#1E40AF`) sur la connexion, l’en-tête et les actions principales.
- **Provisionnement par le Doyen** : création d’un étudiant (matricule + groupe, mot de passe initial
  = prénom) et d’un enseignant (e-mail + département) depuis `Administration → Comptes`.

## Stack

| Domaine  | Choix                                                                             |
| -------- | --------------------------------------------------------------------------------- |
| Monorepo | npm workspaces (`backend`, `frontend`), un seul lockfile                          |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS 3, shadcn/ui, Zod, Axios, React Router |
| Backend  | Node.js 24.23.0, Express 4, TypeScript, Zod                                       |
| Auth     | Better Auth (email + mot de passe), Drizzle adapter                               |
| Base     | Neon PostgreSQL, Drizzle ORM, Drizzle Kit migrations                              |
| Fichiers | Neon Object Storage (S3-compatible), bucket privé `uploads`                       |
| Tests    | Playwright (API et navigateur)                                                    |

## Prérequis

- **Node.js `24.23.0`** (`.nvmrc`) et npm `11.21.3`. `engines.node` utilise `24.x` car Vercel
  ne fournit que les versions majeures ; les deux restent sur Node 24.
- Un compte Neon et la CLI (`npm i -g neon@latest`).
- `nvm` sur Fedora/Linux, `nvm-windows` sur Windows.

## Installation (Fedora / Linux)

```bash
nvm install        # lit .nvmrc
nvm use
node -v            # v24.23.0
npm -v
npm ci
```

> Cette machine utilise `fnm` ; les commandes équivalentes sont `fnm install && fnm use`.

## Installation (Windows)

```powershell
nvm install        # lit .nvmrc -> 24.23.0
nvm use 24.23.0
node -v
npm -v
npm ci
```

Ne copiez jamais `node_modules` entre Windows et Linux.

## Environnement

Copiez `.env.example` vers `.env.local` et renseignez les valeurs réelles. Pour le projet Neon
existant, `neon link` puis `neon env pull` écrivent `DATABASE_URL` (pooled) et
`DATABASE_URL_UNPOOLED` (migrations).

Variables principales :

```dotenv
DATABASE_URL=
DATABASE_URL_UNPOOLED=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_ENDPOINT_URL_S3=
AWS_REGION=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3001
WEB_ORIGIN=http://localhost:5173
PORT=3001

# Facultatif : surcharge des comptes de démonstration du seed.
DEMO_DOYEN_PASSWORD=
```

Les secrets restent côté backend. Ne les exposez jamais via `VITE_*`.

## Base de données et données de démonstration

```bash
npm run db:migrate -w backend   # applique les migrations (connexion directe)
npm run db:seed -w backend      # recrée les données de démonstration
```

Le seed est idempotent pour les comptes, départements, groupes, salles et cours. Il recrée les
séances, présences, supports et notes de démonstration. Si le réseau local interrompt la connexion
Neon, relancez simplement la commande : le seed repart d’un état cohérent.

### Comptes de démonstration

| Profil              | Identifiant              | Mot de passe |
| ------------------- | ------------------------ | ------------ |
| Doyen               | `Doyen@gmail.com`        | `Doyen`      |
| Chef de département | `chef.info@demo.test`    | `Amel`       |
| Enseignant          | `teacher.info@demo.test` | `Yacine`     |
| Étudiant            | `12345` (matricule)      | `Lina`       |

Ces comptes sont réservés à la démonstration locale. Ne les utilisez pas en production. L’adresse du
Doyen est stockée en minuscules par Better Auth ; la connexion avec `Doyen@gmail.com` fonctionne.
Les étudiants disposent d’un matricule unique stocké comme texte (zéros initiaux préservés) et d’un
mot de passe initial égal à leur prénom. Better Auth stocke uniquement le hash du mot de passe.

Le Doyen peut provisionner un nouvel étudiant ou un nouvel enseignant depuis
`Administration → Comptes → Nouveau compte`. Pour un étudiant, le matricule et le groupe sont
obligatoires ; l’alias interne `matricule@students.local` et le mot de passe initial sont générés
par le serveur. Aucun formulaire d’inscription publique n’existe.

## Lancer l’application

```bash
npm run dev        # API :3001 et web :5173
# ou séparément :
npm run dev:api
npm run dev:web
```

Le web appelle l’API via le proxy Vite (`/api` → `localhost:3001`), ce qui garde le cookie de session
en first-party.

## Déploiement Vercel (Services)

Le dépôt se déploie en **un seul projet Vercel** composé de deux _services_ :

- `backend` (`backend/`, framework Express) : expose `/api/*` et `/health`.
- `frontend` (`frontend/`, framework Vite) : expose tout le reste, avec repli SPA vers `index.html`.

Les deux services partagent le même domaine. Les requêtes `/api/*` restent donc sur la même origine
que le frontend, et le cookie de session reste first-party (aucune configuration CORS nécessaire).

Fichier concerné : `vercel.json` (`services` + rewrites publics). Aucune liaison de service
(_binding_) n’est nécessaire : le navigateur appelle l’API via le chemin public `/api`, et le
backend n’appelle aucun autre service.

Étapes :

1. Importer le dépôt dans Vercel (preset **Other**, pas de Root Directory personnalisé).
2. Ajouter les variables d’environnement (Production **et** Preview) :

   ```text
   DATABASE_URL            # connexion Neon poolée
   DATABASE_URL_UNPOOLED   # utile seulement pour lancer les migrations localement
   AWS_ACCESS_KEY_ID
   AWS_SECRET_ACCESS_KEY
   AWS_ENDPOINT_URL_S3
   AWS_REGION
   BETTER_AUTH_SECRET
   BETTER_AUTH_URL=https://<votre-projet>.vercel.app
   WEB_ORIGIN=https://<votre-projet>.vercel.app
   ```

3. Déployer (`npx vercel` puis `npx vercel --prod`, ou via Git).

`BETTER_AUTH_URL` et `WEB_ORIGIN` doivent correspondre exactement au domaine public, sinon Better
Auth refuse l’origine. Les migrations et le seed ne sont pas exécutés par Vercel : lancez-les depuis
la machine locale (`npm run db:migrate -w backend`, `npm run db:seed -w backend`) contre la base
Neon utilisée en production.

### Utiliser les données déjà présentes sur Vercel

Vercel ne copie pas la base locale : le déploiement lit la base pointée par **sa** variable
`DATABASE_URL`. Pour retrouver les comptes et les données déjà créées (emploi du temps, supports,
notes, présences…), utilisez la même branche Neon en local et sur Vercel :

1. Copiez la valeur de `DATABASE_URL` de `.env.local` (connexion **poolée**) dans les variables
   Vercel, pour **Production et Preview**.
2. Vérifiez la base avec :
   ```bash
   npm run db:check
   ```
   Le script affiche l’hôte, le nombre de lignes par table et tous les comptes (sans mot de passe).
   Les chiffres doivent correspondre à votre base locale.
3. Si la base est vide, appliquez les migrations puis le seed **une seule fois** :
   ```bash
   npm run db:migrate -w backend
   npm run db:seed -w backend
   ```
   Le seed est idempotent, mais il recrée les données de démonstration et supprime les notifications
   et alertes existantes : ne le lancez pas sur une base contenant de vraies données.

`DATABASE_URL_UNPOOLED` ne sert qu’aux migrations Drizzle Kit en local ; inutile de l’ajouter à
Vercel.

## Vérifications

```bash
npm run typecheck
npm run format:check
npm run build
npm run test:api   # tests Playwright API (15 tests)
npm run test:e2e   # parcours navigateur par profil (3 tests)
npx playwright test tests/i18n.spec.ts   # FR/EN/AR, RTL et 360 px (2 tests)
npm run db:check   # contenu de la base et comptes de démonstration
```

Mesures relevées le 2026-12-04 sur le build de production local (`vite preview`, viewport 390 px,
API et base Neon locales) : premier affichage `~156 ms` (FCP), page de connexion visible `~502 ms`,
`/api/timetable` `~0,24 s`, `/api/attendance/me` `~0,24 s`, `/api/materials` `~0,40 s`. Ces
mesures sont indicatives et dépendent du réseau et de la base.

Les tests Playwright supposent que l’application tourne et que le seed a été exécuté. Le test de
conflit échoue volontairement sans créer de séance. Une base de test dédiée reste à mettre en place.

## Documentation

- [`docs/API.md`](./docs/API.md) : routes, rôles et formats.
- [`docs/decisions.md`](./docs/decisions.md) : choix techniques et limites.
- [`PROJECT_MEMORY.md`](./PROJECT_MEMORY.md) : état du projet et passation.

## Notes connues

- Le workflow PUI N1 → N2 → N3 est hors MVP.
- Les notes affichées sont un miroir PROGRES synthétique, pas une intégration réelle.
- Les tests utilisent la base de développement seedée tant qu’une branche Neon de test n’est pas
  créée.
- Certains réseaux locaux résolvent Neon en IPv6 d’abord ; `backend/src/shared/db.ts` force IPv4 et
  désactive la sélection automatique d’adresses pour éviter les timeouts.
- Le scan QR utilise la caméra du navigateur : il faut `localhost` en développement ou HTTPS en
  production.
- Aucun délai de trois jours n’est imposé pour déposer un justificatif : le PDF de référence ne le
  prévoit pas.
