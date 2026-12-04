---
project: BITHACK2.0MATRIX
memory_token: sha256:1f9be4da9a5ca066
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

- Better Auth email/password sessions, no public registration, student login by registration number.
- Role and department administration (Doyen, Chef, Staff, Teacher, Student).
- Weekly/semester timetable with publication, notifications and conflict detection.
- QR attendance, absences, justifications, per-module absence rate and configurable thresholds.
- In-app notifications for timetable, justification and threshold events.
- Versioned course materials (categories, versions) in the private `uploads` bucket.
- Read-only PROGRES grade mirror — no grade write endpoint or UI.
- French product UI, Axios client and React Router.

The PUI validation workflow N1 → N2 → N3 is deliberately out of MVP scope.

## 2. Stack and layout

| Area          | Choice                                                              |
| ------------- | ------------------------------------------------------------------- |
| Monorepo      | npm workspaces (`backend`, `frontend`), one lockfile                |
| Frontend      | React 19, Vite 8, TypeScript, Tailwind CSS 3, shadcn/ui, Zod, Axios |
| Backend       | Node.js 24.23.0, Express 4, TypeScript, Zod                         |
| Auth          | Better Auth (email + password), Drizzle adapter                     |
| Database      | Neon PostgreSQL, Drizzle ORM, Drizzle Kit migrations                |
| File storage  | Neon Object Storage (S3-compatible), private `uploads` bucket       |
| Tests         | Playwright API and browser E2E                                      |
| Local runtime | Direct Node.js + npm scripts; no Docker                             |

```text
backend/
  src/
    modules/
      auth/               Better Auth config, session middleware, roles
      users/              Account/role administration
      departments/        Departments and academic groups
      timetable/          Rooms, courses, sessions, publication, conflict detection
      attendance/         Attendance sheets, QR check-in, absence rates, thresholds
      justifications/     Student absence justifications and N1 review
      notifications/      In-app notifications
      materials/          Versioned and categorised course materials, S3 access
      grades/             Read-only PROGRES mirror
      audit/              Admin action audit log
      profile/            Avatar upload/download
      health/             GET /health
    shared/               env, db, storage, errors, validation
    scripts/seed.ts       Demo data (idempotent for accounts/academic data)
  drizzle/                Committed SQL migrations
frontend/                 React UI (router, French pages, Axios client)
vercel.json               Vercel Services (backend + frontend) routing
tests/                    Playwright API and E2E specs
docs/                     API and decision notes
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

| Date       | Owner | Completed task                                                      | Evidence                                                                |
| ---------- | ----- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 2026-12-03 | Team  | Monorepo foundation, pinned Node.js/npm, cross-platform docs        | root `package.json`, `.nvmrc`, `README.md`                              |
| 2026-12-03 | Team  | Better Auth, profile page and private avatar storage                | `backend/src/modules/auth/*`, `profile/*`                               |
| 2026-12-03 | Team  | Roles, departments, groups, account administration and audit        | `users/*`, `departments/*`, migration `0001`                            |
| 2026-12-03 | Team  | Timetable, attendance, materials, read-only grades and French UI    | `timetable/*`, `attendance/*`, `materials/*`, `grades/*`, `frontend`    |
| 2026-12-03 | Team  | Migration `0002` with conflict exclusion constraints and demo seed  | `backend/drizzle/0002_*.sql`, `backend/src/scripts/seed.ts`             |
| 2026-12-03 | Team  | Axios client, React Router and role-based navigation                | `frontend/src/lib/api.ts`, `App.tsx`, `components/AppLayout.tsx`        |
| 2026-12-03 | Team  | Playwright API/E2E specs and French documentation                   | `tests/*`, `docs/API.md`, `docs/decisions.md`                           |
| 2026-12-04 | Team  | Student MVP: registration login, timetable, resources, QR, absences | migration `0003`, `attendance/*`, `justifications/*`, `notifications/*` |

## 5. Current state and next work

**Current state**

- The R2 Pédagogie MVP and Student module are implemented in the working tree.
- Migrations `0002` and `0003` have been applied to the linked Neon branch and demo data seeded.
- Demo Doyen login: `Doyen@gmail.com` / `Doyen` (Better Auth stores the e-mail in lowercase).
- Demo Chef: `chef.info@demo.test` / `Amel`; Teacher: `teacher.info@demo.test` / `Yacine`.
- Demo student: registration `12345` / `Lina`; internal alias `12345@students.local`.
- Playwright API (12 tests) and browser E2E (3 tests) pass against the dev server.
- Material upload (v3), version listing and download were exercised manually against Neon Object
  Storage.
- The seed deletes and recreates demo sessions/materials/grades on each run. On a flaky network,
  rerun `npm run db:seed -w backend`; it converges to a coherent state.
- `backend/src/shared/db.ts` forces IPv4 DNS resolution, disables auto address selection and sets a
  15-second connection timeout to reduce timeouts on networks without IPv6.
- The repository uses `backend/` and `frontend/` (no more `apps/`). `vercel.json` deploys them as
  two Vercel Services in one same-origin project: `backend` on `/api/*` and `/health`, `frontend`
  on all other routes.
- Multilingual UI (FR/EN/AR + RTL) with a lightweight context-based i18n layer, a visible language
  selector, `pui.lang` persisted in localStorage, and locale-aware `Intl` formatting.
- Academic Blue branding and the university logo (`frontend/public/logo.png`; the supplied asset is
  a PNG even though the brief names a `.jpg`).
- The Doyen can provision students (unique registration number, group, derived alias and initial
  password) and teachers (email + department) from Administration → Accounts.
- Student audit fixes: enrollment and absence queries only use published, non-cancelled sessions;
  students cannot read the course/room catalogue; deleting a published session notifies the group
  and teacher.
- Tests: Playwright API (15), browser E2E (3) and i18n/RTL (2) pass against the local dev servers.
- Published timetable sessions are locked (`409 SESSION_PUBLISHED`); the course absence threshold is
  editable after creation; threshold alerts re-arm after the rate returns below the threshold.
  Production-build FCP measured at ~156 ms and the login page visible at ~502 ms locally.
- Demo material `TD 1 — Requêtes SQL` is a TD (catégorie `TUTORIAL`), not a TP.

**Next tasks**

- [ ] Deploy to Vercel and set `BETTER_AUTH_URL` / `WEB_ORIGIN` to the public URL.
- [ ] Commit the R2 Pédagogie implementation.
- [ ] Create a dedicated Neon test branch and point Playwright at it.
- [ ] Review whether Staff should receive attendance/material read permissions.
- [ ] Consider a minimal N1 → N2 → N3 request workflow after the hackathon.

## 6. Commands

| Command                          | Purpose                                             |
| -------------------------------- | --------------------------------------------------- |
| `nvm use` / `fnm use`            | Select the pinned Node.js version                   |
| `npm ci`                         | Install exactly from the lockfile                   |
| `npm run dev`                    | Start API (`:3001`) and web (`:5173`) together      |
| `npm run typecheck`              | TypeScript checks for both apps                     |
| `npm run format:check`           | Prettier check                                      |
| `npm run build`                  | Build API and web                                   |
| `npm run db:generate -w backend` | Generate a migration from the Drizzle schema        |
| `npm run db:migrate -w backend`  | Apply pending migrations with the direct connection |
| `npm run db:seed -w backend`     | Recreate demo data                                  |
| `npm run test:api`               | Playwright API tests                                |
| `npm run test:e2e`               | Playwright browser tests                            |
| `npm run memory:check`           | Verify this file's memory token                     |
| `npm run memory:update`          | Recompute the memory token after editing this file  |

Implemented API endpoints are documented in `docs/API.md`.

## 7. Decisions and constraints

- Grades are **read-only**. Never add a POST/PATCH/DELETE route or a grade input form.
- Better Auth owns passwords, sessions, cookies and renewal. Public sign-up is disabled.
- Students log in with a unique text registration number mapped to `matricule@students.local`.
- Conflict safety is enforced by PostgreSQL exclusion constraints, not only by the service.
- Sessions are dated rows; there is no stored recurrence model. Students only see published rows.
- Absence rate = unjustified absences / recorded sessions; accepted justifications are excluded.
- Module thresholds are stored in `course.absence_threshold`; alerts fire once per student/module.
- QR tokens expire after two minutes and only the authenticated student can be checked in.
- Materials are versioned immutably; binaries stay in the private `uploads` bucket.
- Access is authorized from the server-side session; client-supplied role/group ids are not trusted.
- No 3-day justification deadline: the reference PDF does not define one.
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
- Migrations `0002` and `0003` applied; `class_session` has the three exclusion constraints.
- `GET /health` returns `200`.
- Doyen sign-in with `Doyen@gmail.com` / `Doyen` works; student sign-in with `12345` / `Lina` works.
- Demo seed created 10 sessions, attendance records (including one unjustified absence), 4
  materials, 7 versions and 28 grades.
- `npm run test:api` passes 12/12 tests; `npm run test:e2e` passes 3/3 tests.
- QR generation and scan were checked manually: valid scan returns `PRESENT`/`QR`; another group
  returns `WRONG_GROUP`; unknown token returns `INVALID_QR_CODE`.
- Justification upload, N1 acceptance and rate recalculation were checked manually through the API.
- Threshold crossing created student and Chef notifications at the module's configured threshold.
- Teacher material upload/version/download was exercised manually against Neon Object Storage.

Known gaps:

- The network to Neon can be intermittent; the seed may need one retry.
- Playwright currently runs against the development database, not a dedicated test branch.
- The N1 → N2 → N3 validation workflow is not implemented; only the N1 Chef review is available.
- PROGRES grades are synthetic demo data, not a real integration.
- Enrolled modules are derived from the group's planned sessions, not from a separate PROGRES
  enrollment table.
- The camera scanner requires localhost or HTTPS; manual token entry is available as fallback.
