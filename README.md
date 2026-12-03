# BITHACK2.0MATRIX

Generic hackathon foundation (pre-brief). Before the product brief exists this repo only contains:

- A neutral Login / sign-up screen (`apps/web`) wired to Better Auth email/password.
- A minimal Express API with a `/health` endpoint, Neon PostgreSQL (Drizzle) and Neon Object Storage clients (`apps/api`).
- Better Auth email/password authentication (`/api/auth/*`) with the official Drizzle auth schema.
- A simple profile page where signed-in users can upload a profile picture to the private `uploads` bucket.
- Linked to the existing Neon project `hackathon-dev` (`production` branch); schema changes go through Drizzle Kit migrations.

No product-specific features, tables, entities or endpoints exist beyond authentication and profile pictures.

## Prerequisites

- **Node.js `24.23.0`** (pinned in `.nvmrc` and `package.json` `engines.node`) and npm `11.21.3`.
- A Neon account/CLI (`npm i -g neon@latest`).

## Setup (Fedora / Linux)

```bash
# Install and select the pinned Node version
nvm install        # reads .nvmrc
nvm use
node -v            # must print v24.23.0
npm -v

# Install dependencies exactly from the lockfile
npm ci
```

> This machine was set up with `fnm` instead of `nvm`. The commands are equivalent for the pinned version:
> `fnm install && fnm use`.

## Setup (Windows)

1. Install [nvm-windows](https://github.com/coreybutler/nvm-windows).
2. In a terminal at the repo root:
   ```powershell
   nvm install   # reads .nvmrc -> 24.23.0
   nvm use 24.23.0
   node -v
   npm -v
   ```
3. `npm ci`

Do not copy `node_modules` between operating systems.

## Environment variables

Copy `.env.example` to `.env.local` (gitignored) and fill in real values. For the existing Neon project, `neon link` / `neon env pull` writes `DATABASE_URL` (pooled, runtime) and `DATABASE_URL_UNPOOLED` (direct, migrations) automatically.

Real `.env*` files are never committed; only `.env.example` placeholders are tracked. Never expose these values through `VITE_*` frontend variables.

## Neon

```bash
neon link        # links this repo to the existing hackathon-dev project (writes .neon, gitignored)
neon env pull    # refreshes .env.local from the linked branch
```

Do not create another Neon project or branch for this app.

This app is linked to **`hackathon-dev`** (`proud-wind-95813032`), branch **`production`** (`br-dry-pine-bgei7bsg`). In the Neon console, make sure the project switcher shows `hackathon-dev`; other projects in the account (for example `REZGA` / `green-dawn-40469449`) are unrelated and will look empty.

Console links:

- Tables: https://console.neon.tech/app/projects/proud-wind-95813032/branches/br-dry-pine-bgei7bsg/tables
- Object storage: https://console.neon.tech/app/projects/proud-wind-95813032/branches/br-dry-pine-bgei7bsg/storage

## Auth and profile

Better Auth (email + password sign-up and sign-in) is mounted at `/api/auth/*`. Better Auth tables (`user`, `session`, `account`, `verification`) are created by the committed migration. The app uses the pooled `DATABASE_URL`; migrations use the direct `DATABASE_URL_UNPOOLED`.

```bash
npm run db:generate -w apps/api   # generate a migration from the Drizzle schema
npm run db:migrate -w apps/api    # apply pending migrations (direct connection)
```

The web app calls the API through the Vite dev proxy (`/api` → `localhost:3001`), so the session cookie stays first-party.

Signed-in users land on a simple profile page and can upload a JPEG/PNG/WebP profile picture (max 2 MB). Files go to the private `uploads` bucket under `avatars/<userId>`; only the picture URL is stored in `user.image`.

| Method | Path                  | Auth | Description                                |
| ------ | --------------------- | ---- | ------------------------------------------ |
| POST   | `/api/profile/avatar` | Yes  | Raw image body, `Content-Type: image/*`    |
| GET    | `/api/profile/avatar` | Yes  | Returns the current user's profile picture |

A single dev test user exists for manual login checks: `dev@local.test` (password is `TEST_USER_PASSWORD` in `.env.local`). The sign-up form can create additional accounts.

## Run

```bash
npm run dev        # starts the API (:3001) and web (:5173) together
# or one at a time:
npm run dev:api
npm run dev:web
```

## Build / checks

```bash
npm run typecheck   # TypeScript (both apps)
npm run build       # production build (both apps)
npm run format:check
```

## Verify Neon connectivity

```bash
npm run build -w apps/api
npm run verify:neon -w apps/api   # SELECT 1 + HeadBucket(uploads)
```

## Verify /health

```bash
npm run dev:api
curl http://localhost:3001/health
# => {"success":true,"data":{"status":"ok"}}
```
