# BITHACK2.0MATRIX — PUI R2 Pédagogie

Prototype du guichet numérique de l’université pour la rubrique **R2 Pédagogie**. Il couvre trois
profils — étudiant, enseignant, chef de département — et remplace les emplois du temps affichés, les
feuilles de présence papier et l’envoi de supports de cours par e-mail.

## Fonctionnalités

- **Emploi du temps** : séances par semaine, vues filtrées par rôle, création par le Chef ou le
  Doyen, détection des conflits enseignant / salle / groupe avec message explicite et garantie en
  base de données.
- **Feuilles de présence numériques** : saisie par l’enseignant assigné, historique et taux de
  présence pour l’étudiant, statistiques pour le Chef et le Doyen.
- **Supports de cours versionnés** : upload de `v1`, `v2`, …, historique et téléchargement contrôlé
  par groupe, département et affectation d’enseignement. Fichiers dans le bucket privé `uploads`.
- **Notes PROGRES en lecture seule** : aucun formulaire ni route d’écriture. Le prototype affiche un
  miroir synthétique clairement identifié ; en production, l’import vient de PROGRES.
- **Comptes et rôles** : inscription publique limitée à Étudiant/Enseignant, Doyen unique, Chef créé
  par le Doyen, personnel géré par le Doyen ou son supérieur direct.

## Stack

| Domaine  | Choix                                                                             |
| -------- | --------------------------------------------------------------------------------- |
| Monorepo | npm workspaces (`apps/*`), un seul lockfile                                       |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS 3, shadcn/ui, Zod, Axios, React Router |
| Backend  | Node.js 24.23.0, Express 4, TypeScript, Zod                                       |
| Auth     | Better Auth (email + mot de passe), Drizzle adapter                               |
| Base     | Neon PostgreSQL, Drizzle ORM, Drizzle Kit migrations                              |
| Fichiers | Neon Object Storage (S3-compatible), bucket privé `uploads`                       |
| Tests    | Playwright (API et navigateur)                                                    |

## Prérequis

- **Node.js `24.23.0`** (`.nvmrc` et `engines.node`) et npm `11.21.3`.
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
DEMO_PASSWORD=
```

Les secrets restent côté backend. Ne les exposez jamais via `VITE_*`.

## Base de données et données de démonstration

```bash
npm run db:migrate -w apps/api   # applique les migrations (connexion directe)
npm run db:seed -w apps/api      # recrée les données de démonstration
```

Le seed est idempotent pour les comptes, départements, groupes, salles et cours. Il recrée les
séances, présences, supports et notes de démonstration. Si le réseau local interrompt la connexion
Neon, relancez simplement la commande : le seed repart d’un état cohérent.

### Comptes de démonstration

| Profil              | Adresse e-mail           | Mot de passe |
| ------------------- | ------------------------ | ------------ |
| Doyen               | `Doyen@gmail.com`        | `Doyen`      |
| Chef de département | `chef.info@demo.test`    | `Demo1234!`  |
| Enseignant          | `teacher.info@demo.test` | `Demo1234!`  |
| Étudiant            | `student@demo.test`      | `Demo1234!`  |

Ces comptes sont réservés à la démonstration locale. Ne les utilisez pas en production. L’adresse du
Doyen est stockée en minuscules par Better Auth ; la connexion avec `Doyen@gmail.com` fonctionne.

## Lancer l’application

```bash
npm run dev        # API :3001 et web :5173
# ou séparément :
npm run dev:api
npm run dev:web
```

Le web appelle l’API via le proxy Vite (`/api` → `localhost:3001`), ce qui garde le cookie de session
en first-party.

## Vérifications

```bash
npm run typecheck
npm run format:check
npm run build
npm run test:api   # tests Playwright API
npm run test:e2e   # parcours navigateur par profil
```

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
- Certains réseaux locaux résolvent Neon en IPv6 d’abord ; `apps/api/src/shared/db.ts` force IPv4 et
  désactive la sélection automatique d’adresses pour éviter les timeouts.
