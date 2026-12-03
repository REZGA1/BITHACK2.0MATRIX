---
project: BITHACK2.0MATRIX
memory_token: sha256:8232f9124fe0c589
updated_at: 2026-12-04
base_commit: 0a58f97
verified_checks:
  - npm run typecheck
  - npm run format:check
  - npm run build
  - npm run test:api
  - npm run test:e2e
  - GET /health -> 200
---

# Project Memory

> **Read this file before exploring the repository.**
> `memory_token` is a fingerprint of this file's content. It is a cache key, **not** a secret or an authentication token. If your AI session already has this token and the file has not changed, reuse this summary and avoid re-scanning the codebase. If it differs, read only the sections that changed, then run `npm run memory:update` after editing this file.

## 1. What this project is

Prototype PUI **R2 Pédagogie** for the hackathon. It serves three primary profiles — Student,
Teacher, Department Head (`CHEF_DE_DEPARTEMENT`) — plus Doyen and Staff administration.

Implemented:

- Email/password auth with Better Auth, sessions and profile pictures.
- Role and department administration (Doyen, Chef, Staff, Teacher, Student).
- Weekly timetable with teacher/room/group conflict detection.
- Digital attendance sheets, student history/rate and department statistics.
- Versioned course materials in the private `uploads` bucket with access control.
- Read-only PROGRES grade mirror — no grade write endpoint or UI.
- French product UI, Axios client and React Router.

The PUI validation workflow N1 → N2 → N3 is deliberately out of MVP scope.

## 2. Stack and layout

| Area          | Choice                                                              |
| ------------- | ------------------------------------------------------------------- |
| Monorepo      | npm workspaces (`apps/*`), one lockfile                             |
| Frontend      | React 19, Vite 8, TypeScript, Tailwind CSS 3, shadcn/ui, Zod, Axios |
| Backend       | Node.js 24.23.0, Express 4, TypeScript, Zod                         |
| Auth          | Better Auth (email + password), Drizzle adapter                     |
| Database      | Neon PostgreSQL, Drizzle ORM, Drizzle Kit migrations                |
| File storage  | Neon Object Storage (S3-compatible), private `uploads` bucket       |
| Tests         | Playwright API and browser E2E                                      |
| Local runtime | Direct Node.js + npm scripts; no Docker                             |

```text
apps/
  web/                    React UI (router, French pages, Axios client)
  api/
    src/
      modules/
        auth/               Better Auth config, session middleware, roles
        users/              Account/role administration
        departments/        Departments and academic groups
        timetable/          Rooms, courses, sessions, conflict detection
        attendance/         Attendance sheets and statistics
        materials/          Versioned course materials and S3 access
        grades/             Read-only PROGRES mirror
        audit/              Admin action audit log
        profile/            Avatar upload/download
        health/             GET /health
      shared/               env, db, storage, errors, validation
    drizzle/                Committed SQL migrations
    src/scripts/seed.ts     Demo data (idempotent for accounts/academic data)
tests/                      Playwright API and E2E specs
docs/                       API and decision notes
```

## 3. Team and ownership

Replace the placeholder names with the real team names.

| Owner      | Main focus                                   |
| ---------- | -------------------------------------------- |
| You        | Architecture, backend, auth, database        |
| Teammate 1 | UI implementation                            |
| Teammate 2 | Manual tests and Playwright runs             |
| Teammate 3 | Requirements notes, API docs, synthetic data |

## 4. Completed tasks

| Date       | Owner | Completed task                                                     | Evidence                                                             |
| ---------- | ----- | ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 2026-12-03 | Team  | Monorepo foundation, pinned Node.js/npm, cross-platform docs       | root `package.json`, `.nvmrc`, `README.md`                           |
| 2026-12-03 | Team  | Better Auth, profile page and private avatar storage               | `apps/api/src/modules/auth/*`, `profile/*`                           |
| 2026-12-03 | Team  | Roles, departments, groups, account administration and audit       | `users/*`, `departments/*`, migration `0001`                         |
| 2026-12-03 | Team  | Timetable, attendance, materials, read-only grades and French UI   | `timetable/*`, `attendance/*`, `materials/*`, `grades/*`, `apps/web` |
| 2026-12-03 | Team  | Migration `0002` with conflict exclusion constraints and demo seed | `apps/api/drizzle/0002_*.sql`, `apps/api/src/scripts/seed.ts`        |
| 2026-12-03 | Team  | Axios client, React Router and role-based navigation               | `apps/web/src/lib/api.ts`, `App.tsx`, `components/AppLayout.tsx`     |
| 2026-12-03 | Team  | Playwright API/E2E specs and French documentation                  | `tests/*`, `docs/API.md`, `docs/decisions.md`                        |

## 5. Current state and next work

**Current state**

- The R2 Pédagogie MVP is implemented in the working tree.
- Migration `0002` has been applied to the linked Neon `production` branch and demo data seeded.
- Demo Doyen login: `Doyen@gmail.com` / `Doyen` (Better Auth stores the e-mail in lowercase).
- Other demo accounts: `chef.info@demo.test`, `teacher.info@demo.test`, `student@demo.test`
  with password `Demo1234!`.
- Playwright API (6 tests) and browser E2E (3 tests) pass against the dev server.
- Material upload (v3), version listing and download were exercised manually against Neon Object
  Storage.
- The seed deletes and recreates demo sessions/materials/grades on each run. On a flaky network,
  rerun `npm run db:seed -w apps/api`; it converges to a coherent state.
- `apps/api/src/shared/db.ts` forces IPv4 DNS resolution, disables auto address selection and sets a
  15-second connection timeout to reduce timeouts on networks without IPv6.

**Next tasks**

- [ ] Commit the R2 Pédagogie implementation.
- [ ] Create a dedicated Neon test branch and point Playwright at it.
- [ ] Review whether Staff should receive attendance/material read permissions.
- [ ] Consider a minimal N1 → N2 → N3 request workflow after the hackathon.

## 6. Commands

| Command                           | Purpose                                             |
| --------------------------------- | --------------------------------------------------- |
| `nvm use` / `fnm use`             | Select the pinned Node.js version                   |
| `npm ci`                          | Install exactly from the lockfile                   |
| `npm run dev`                     | Start API (`:3001`) and web (`:5173`) together      |
| `npm run typecheck`               | TypeScript checks for both apps                     |
| `npm run format:check`            | Prettier check                                      |
| `npm run build`                   | Build API and web                                   |
| `npm run db:generate -w apps/api` | Generate a migration from the Drizzle schema        |
| `npm run db:migrate -w apps/api`  | Apply pending migrations with the direct connection |
| `npm run db:seed -w apps/api`     | Recreate demo data                                  |
| `npm run test:api`                | Playwright API tests                                |
| `npm run test:e2e`                | Playwright browser tests                            |
| `npm run memory:check`            | Verify this file's memory token                     |
| `npm run memory:update`           | Recompute the memory token after editing this file  |

Implemented API endpoints are documented in `docs/API.md`.

## 7. Decisions and constraints

- Grades are **read-only**. Never add a POST/PATCH/DELETE route or a grade input form.
- Better Auth owns passwords, sessions, cookies and renewal.
- Conflict safety is enforced by PostgreSQL exclusion constraints, not only by the service.
- Sessions are dated rows; there is no stored recurrence model.
- Materials are versioned immutably; binaries stay in the private `uploads` bucket.
- Access is authorized from the server-side session; client-supplied role/group ids are not trusted.
- `packages/shared` does not exist yet; keep contracts in each app until a real shared need appears.
- Do not add Docker, microservices or a custom DI container.

## 8. AI handoff protocol

1. Read this file first, before running broad searches or opening many source files.
2. Run `npm run memory:check`. If it passes and your cached token matches, trust this summary.
3. Open only the files needed for the current task.
4. If you change the code, update section 4 or 5 and run `npm run memory:update`.
5. If `npm run memory:check` fails, the memory is stale: re-read the changed sections and update the token.
6. Keep this file compact. Move long historical detail to a separate document instead of growing it indefinitely.

## 9. Verification notes and known gaps

Verified on 2026-12-04:

- `npm run typecheck`, `npm run format:check` and `npm run build` pass.
- Migration `0002` applied; `class_session` has the three exclusion constraints.
- `GET /health` returns `200`.
- Doyen sign-in with `Doyen@gmail.com` / `Doyen` works; `/api/me`, `/api/timetable`, `/api/users`
  and `/api/grades` return scoped data.
- Demo seed created 10 sessions, attendance records, 4 materials, 7 versions and 28 grades.
- `npm run test:api` passes 6/6 tests; `npm run test:e2e` passes 3/3 tests.
- Teacher material upload created `v3`, and the authenticated download returned the expected file.
- A valid session create (201) followed by delete (204) succeeded through the API.

Known gaps:

- The network to Neon can be intermittent; the seed may need one retry. The final material version
  count may be higher than 7 if a verification upload was performed after seeding.
- Playwright currently runs against the development database, not a dedicated test branch.
- The N1 → N2 → N3 validation workflow is not implemented.
- PROGRES grades are synthetic demo data, not a real integration.
