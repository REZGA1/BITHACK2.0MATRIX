---
project: BITHACK2.0MATRIX
memory_token: sha256:43c19bebe2b2a2fe
updated_at: 2026-12-05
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

Prototype PUI **R2 Pédagogie** for the hackathon. It serves the six profiles of the reference
specification — A1 student, A2 teacher, A3 ATS staff, N1 department head, N2 faculty, N3 rectorate —
plus the legacy Doyen/Staff/Teacher/Student administration. The per-role specification lives in
`docs/roles/00-index.md` and one file per role (`A1`…`N3`); read only the file of the role being
worked on.

Implemented:

- Better Auth email/password sessions, no public registration, student login by registration number.
- Role and department administration (Doyen, Chef, Staff, Teacher, Student; Rectorat seeded).
- University calendar CRUD for the Rectorat, N1/N2/N3 dashboard, weekly/semester timetable with
  publication, notifications and conflict detection.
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

| Date       | Owner | Completed task                                                                                              | Evidence                                                                                                                                  |
| ---------- | ----- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | Team  | Monorepo foundation, pinned Node.js/npm, cross-platform docs                                                | root `package.json`, `.nvmrc`, `README.md`                                                                                                |
| 2026-12-03 | Team  | Better Auth, profile page and private avatar storage                                                        | `backend/src/modules/auth/*`, `profile/*`                                                                                                 |
| 2026-12-03 | Team  | Roles, departments, groups, account administration and audit                                                | `users/*`, `departments/*`, migration `0001`                                                                                              |
| 2026-12-03 | Team  | Timetable, attendance, materials, read-only grades and French UI                                            | `timetable/*`, `attendance/*`, `materials/*`, `grades/*`, `frontend`                                                                      |
| 2026-12-03 | Team  | Migration `0002` with conflict exclusion constraints and demo seed                                          | `backend/drizzle/0002_*.sql`, `backend/src/scripts/seed.ts`                                                                               |
| 2026-12-03 | Team  | Axios client, React Router and role-based navigation                                                        | `frontend/src/lib/api.ts`, `App.tsx`, `components/AppLayout.tsx`                                                                          |
| 2026-12-03 | Team  | Playwright API/E2E specs and French documentation                                                           | `tests/*`, `docs/API.md`, `docs/decisions.md`                                                                                             |
| 2026-12-04 | Team  | Student MVP: registration login, timetable, resources, QR, absences                                         | migration `0003`, `attendance/*`, `justifications/*`, `notifications/*`                                                                   |
| 2026-12-04 | Team  | Complete Student A1: EMD, debts, count thresholds, iCal, real-time, decisions                               | migrations `0004`, `0005`, tests API 22 / E2E 5 / i18n 2                                                                                  |
| 2026-12-04 | Team  | Read-only avatars for every role + unique seeded web portraits                                              | `profile/*`, `auth.service`, `seed.ts`, `ProfilePage.tsx`, API/E2E tests                                                                  |
| 2026-12-04 | Team  | Complete Teacher (A2): preferences, workload, absences, attendance, EMD, PDFs                               | migration `0006`, `teaching/*`, `teacher-absences/*`, `teacher-documents/*`, tests API 29 / E2E 6 / i18n 2                                |
| 2026-12-05 | Team  | M1 timetable rules: normal/Ramadan grid, holidays blocked                                                   | `timetable.grid.ts`, `timetable.service.ts`, `SessionForm.tsx`, `RamadanGridEditor.tsx`, migration `0008`, API/E2E tests                  |
| 2026-12-05 | Team  | Error visibility and Student navigation cleanup                                                             | shared `ErrorAlert`, QR/scanner inline errors, justifications + decisions merged, `DecisionsPage.tsx` removed                             |
| 2026-12-05 | Team  | Six-role specification split and A2 docs folded                                                             | `docs/roles/00-index.md`, `A1`…`N3`, `README.md`, `docs/decisions.md`                                                                     |
| 2026-12-05 | Team  | Student e-mail notifications (N-03/N-04) and A1 kit seed                                                    | migration `0009`, `notifications/*`, `NotificationsPage.tsx`, `seed.ts`, API/E2E tests                                                    |
| 2026-12-05 | Team  | N3 rectorate, calendar CRUD, N1/N2/N3 dashboard, privacy and expanded kit                                   | `calendar/*`, `dashboard/*`, `RECTORAT`, `DashboardPage.tsx`, `CalendarPage.tsx`, `seed.ts`, API/E2E tests                                |
| 2026-12-05 | Team  | Light/dark/system theme and A2 gaps V-07, RG-08, AE-06                                                      | `lib/theme.tsx`, `ThemeToggle.tsx`, `index.css`, `timetable.service.ts`, `teaching.service.ts`, `theme.spec.ts`                           |
| 2026-12-05 | Team  | True-black theme and student e-mail preference fix                                                          | `index.css`, `NotificationsPage.tsx`, `translations.ts`, `e2e.spec.ts`, `theme.spec.ts`                                                   |
| 2026-12-05 | Team  | Saturday–Thursday week and Chef-defined session times                                                       | `timetable.grid.ts`, `timetable.service.ts`, `SessionForm.tsx`, `format.ts`, `TimetablePage.tsx`, `seed.ts`, API tests                    |
| 2026-12-05 | Team  | Resend e-mail chain fixed; Lina (12345) inbox linked and opt-in enabled                                     | `email.ts`, `env.ts`, `index.ts`, `.env.example`, `README.md`, `docs/decisions.md`, real Resend send                                      |
| 2026-12-05 | Team  | A2 remaining MVPs: V-01, V-03, V-07, E-09, AE-02                                                            | migration `0010`, `background-tasks.ts`, `exams/*`, `ExamAdminPage.tsx`, tests API 46 / E2E 12                                            |
| 2026-12-05 | Team  | Complete A3 Personnel ATS: calendar read, room attribution, occupancy, editions                             | migration `0011`, `editions/*`, `RoomsPage.tsx`, `AtsExamsPage.tsx`, seed 12 typed rooms, tests API 52 / E2E 13                           |
| 2026-12-05 | Team  | Professional UI/UX redesign: tokens, mega menu, mobile drawer, dashboards, footer                           | `index.css`, `AppLayout.tsx`, `navigation.ts`, `ui/page.tsx`, dashboards, login, notifications; tests 68/68                               |
| 2026-12-05 | Team  | Academic login panel image, left drawer, navy navbar and muted footer                                       | `frontend/public/rectorat.webp`, `LoginPage.tsx`, `AppLayout.tsx`, `Brand.tsx`, `index.css`                                               |
| 2026-12-05 | Team  | Trigger-anchored nav dropdowns, responsive login, navbar language selector                                  | `AppLayout.tsx`, `LoginPage.tsx`; typecheck/build/format and browser E2E 13/13 pass                                                       |
| 2026-12-05 | Team  | N1 MVP completion: M0 UI, proposals, conflict report, editions D-03/04/05, TB-02/03/04, debt-aware capacity | `TeachingAdminPage.tsx`, `EditionsPage.tsx`, `teaching.service.ts`, `timetable.service.ts`, `dashboard.service.ts`, tests API 57 / E2E 15 |
| 2026-12-05 | Team  | Navbar overlap fix: avatar-only user menu frees space for the desktop mega menu  | `AppLayout.tsx`; typecheck and Prettier pass, no overlap at 1024–1920                                                   |

## 5. Current state and next work

**Current state**

- The R2 Pédagogie MVP and the **complete Student (A1) and Teacher (A2) roles** are implemented in the
  working tree.
- Migrations `0002`–`0010` have been applied to the linked Neon branch and demo data seeded.
- Demo Doyen login: `Doyen@gmail.com` / `Doyen` (Better Auth stores the e-mail in lowercase).
- Demo Chef: `chef.info@demo.test` / `Amel`; Teacher: `teacher.info@demo.test` / `Yacine`;
  vacataire `teacher.math@demo.test` / `Omar`; cross-department `teacher.cross@demo.test` / `Ines`.
- Demo student: registration `12345` / `Lina`; indebted student `12346` / `Yasmine`; decision
  student `12349` / `Anis`.
- Playwright API (46 tests), browser E2E (12 tests), i18n/RTL (2 tests) and the theme test pass
  against the dev server. The API suite includes a real WebSocket delivery assertion and A2
  permission checks.
- A2 adds `teaching`, `teacher-absences`, `teacher-documents` and EMD scheduling modules, teacher
  attendance corrections/offline sync/PDF, teacher exams/calendar/iCal, and FR/EN/AR UI pages.
  The five former A2 MVP gaps are closed: V-01 campaign-opening notification at the real opening,
  V-03 automatic J-2 reminder, V-07 assignment-filtered teacher selector with preferred slots first,
  E-09 EMD write/conflicts/proposals/publication (`/app/examens-admin`), and AE-02 detection on
  serverless deployments. `backend/src/shared/background-tasks.ts` runs the time-based rules from
  the local interval and from the first API request of each minute; `POST /api/internal/sweeps`
  forces them in development/test only.
- Session creation enforces V-07 (`TEACHER_NOT_ASSIGNED`) and returns RG-08 `warnings` (teacher/group
  daily load, unavailable wish slot, indebted overlap); AE-06 replacements count in the workload.
- The UI has a 3-state theme (light/black/system, `pui.theme`) on the login page and every role shell.
  The dark option is a true neutral black (`0 0% 0%`, greyscale surfaces) labelled « Noir », not a
  navy tint, with `dark:` variants on badges/alerts.
- N3 (`RECTORAT`) is implemented: `rectorat@demo.test` / `Rectorat`, calendar CRUD, global timetable
  read and the global dashboard. `GET /api/dashboard` also serves N1 (department scope) and N2
  (university scope). Justifications are now visible only to the student and the Chef.
- The demo kit now has 24 groups (2 specialties × 2 sections × 3 groups), 8 permanent + 2 vacataire
  teachers, 6 modules (1 uncounted) and 30 students per group. Extra students are roster rows without
  Better Auth accounts; the named demo accounts remain the only logins. Ramadan grids and three
  February 2027 sessions are seeded.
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
- The new CDC is split into `docs/roles/00-index.md` (RBAC, RG-01→RG-22, M4 matrix, data model,
  kit, NFR, deliverables, scoring) plus six role files. CDC sections are reproduced verbatim; the
  "Traçabilité projet" sections are repository analysis and are labelled as such. The former
  `teacher-a2-requirements-traceability.md` and `teacher-a2-implementation-report.md` were merged
  into `docs/roles/A2-enseignant.md` and removed.
- Academic Blue branding and the university logo (`frontend/public/logo.png`; the supplied asset is
  a PNG even though the brief names a `.jpg`).
- The Doyen can provision students (unique registration number, group, derived alias and initial
  password) and teachers (email + department) from Administration → Accounts.
- Student audit fixes: enrollment and absence queries only use published, non-cancelled sessions;
  students cannot read the course/room catalogue; deleting a published session notifies the group
  and teacher.
- M1 timetable rules are enforced in the API and UI: the week runs Saturday–Thursday with Friday as
  the only non-teaching weekday, the shared `08:00–09:30` … `16:20–17:50` grid for the Doyen and
  automatic actions, public holidays/vacations refused, and an optional Chef-configured Ramadan grid.
  The Chef sets the start and end time of each session freely (including Saturday). The seed creates
  Saturday sessions and no longer skips the live QR session on Saturday.
- Student UI errors use the shared `ErrorAlert` (smooth scroll + focus). QR check-in and session
  creation also show the message inline next to the triggering control.
- The standalone `Décisions` tab is removed; official decisions now render inside
  `Mes justificatifs`, and justification cards show the Chef decision and rejection reason.
- The legacy `teaching_need` table was renamed to `teaching_need_legacy` and recreated with the
  current Drizzle columns/FKs so the seed can complete on the linked Neon branch.
- Tests: Playwright API (37), browser E2E (11) and i18n/RTL (2) pass against the local dev servers.
- Published timetable sessions are locked (`409 SESSION_PUBLISHED`) except through explicit
  `reschedule`/`absence`/`replacement`/`makeup` actions.
- Student A1 now includes: count-based absence rules (default 5, module and CM toggles, pre-warning
  and exceeded alerts), 3-working-day justification deadline with student reason, EMD schedule with
  section/sub-group room assignment, academic debts with overlap choice, 20 s QR renewal and a
  15-minute attendance window, duplicate-scan rejection, iCal export, debt-aware resources,
  official exclusion decisions with PDF verification, authentic WebSocket notifications with REST
  fallback, opt-in Resend e-mail with a student-declared address, and the aggregated Student
  overview.
- Student UX adds exams, debts, decisions, own justifications, day/week/semester timetable views,
  replacement/make-up/teacher-absence status, Ramadan/holiday calendar and iCal export.
- Performance on the production build: FCP ~156 ms, login visible ~508 ms, dashboard heading
  ~0.98 s after sign-in, timetable ~0.12 s, exams ~0.08 s, overview API ~0.36–0.41 s.
- Profile pictures are **read-only for every role**: the profile UI has no file input,
  `POST /api/profile/avatar` returns `403 AVATAR_READ_ONLY`, and Better Auth rejects `image` in
  generic user updates. The seed assigns a distinct Random User Generator portrait to each of the
  18 seeded personas.
- Demo material `TD 1 — Requêtes SQL` is a TD (catégorie `TUTORIAL`), not a TP.
- The seed creates a live QR session for whichever demo group is free at seed time, plus six
  historical INF302 absences, an exam plan and a confirmed decision. The A1 demo kit is now
  aligned: a sixth uncounted module (`INF304`), three indebted students (one overlapping), and the
  exact absence history 4/5/6 in INF301 TD, 7 in INF304, and 6 in INF303 of which only 3 TD count.
- N-03/N-04: e-mail is opt-in and disabled by default. Migration `0009` adds
  `notification_preference.contact_email`; students declare their own address in the Notifications
  page, while staff/teachers fall back to the account e-mail. Resend needs `RESEND_API_KEY` and a
  valid `EMAIL_FROM`; a personal Gmail address is refused (`403`), so the demo uses
  `onboarding@resend.dev`, which only delivers to the Resend account owner. The key is configured in
  the root `.env.local` and in Vercel Production/Preview; production needs a new deployment to read
  it. Lina (`demo-student`, registration `12345`) is linked to `rezigabderahmane@gmail.com` with the
  opt-in enabled. The API logs the channel state at startup and every delivery failure with the
  recipient; empty `RESEND_API_KEY` / `EMAIL_FROM` mean "disabled" and no longer break startup.
  The preferences UI still saves the address and the opt-in when Resend is not configured (the
  checkbox only requires a deliverable address, not a server key).
- A3 (`STAFF`) is implemented as a read-only logistics profile: university-calendar read, department
  timetable with specialty/group/teacher/room filters, published EMD planning, room list with
  attribution metadata, weekly occupancy plan (published courses + published EMD, rate on the
  department grid) and the existing notification centre/preferences. New pages: `RoomsPage.tsx` and
  `AtsExamsPage.tsx`; the edition PDFs are served by `backend/src/modules/editions/`. The Doyen can
  reassign a room from Administration → Resources with a mandatory motive, audited as
  `ROOM_ATTRIBUTED`. Maintenance rooms refuse sessions (`409 ROOM_UNAVAILABLE`). Migration `0011`
  is idempotent because the linked branch already had an untracked `room.status` column. A3 has no
  mandatory M4 event, so no new notification type was invented.

- N1 MVP completion: `/app/voeux` runs the full M0 flow (campaign + needs, submission tracking,
  reminders, campaign admin detail, automatic proposal, bulk validation, direct vacataire
  assignment, department settings). `/app/editions` serves D-01→D-05 (specialty timetable/EMD PDF,
  teacher timetable/workload PDF, room occupancy grid). `GET /api/dashboard` adds TB-02
  (`teacherAbsences`), TB-03 (`charges`) and TB-04 (`rooms`). `POST /api/sessions/proposals` (E-04)
  and `GET /api/timetable/conflicts` (E-05) are wired into `SessionForm` and `TimetablePage`.
  RG-07 is now debt-aware (RG-21): the headcount is the group plus indebted students registered for
  the module/group, `POST /api/sessions` refuses an undersized room (`409 ROOM_CAPACITY`), and
  `GET /api/rooms/available` lists compatible free rooms. The session form shows the headcount, the
  debt breakdown and clickable available rooms. Overkill test data (campaigns labelled "… de test")
  is removed by the next seed.
- The interface was redesigned without changing routes or permissions: a restrained navy/neutral
  token system, serif academic accents on the public side, a desktop mega menu, a mobile accordion
  drawer, shared page/stat/empty components, refined dashboards, tables, forms, notifications and a
  compact institutional footer. See `docs/decisions.md` (“Interface et navigation”). No new
  dependency was added.

**Next tasks**

- [x] Complete and verify Student (A1) before starting Teacher/Staff/Chef/Faculty/Rectorat.
- [x] Split the new CDC into one specification file per role (`docs/roles/`).
- [x] Add the N3 `RECTORAT` role, the university-calendar CRUD (C-01, RG-19) and the global
      dashboard (TB-06).
- [x] Align the A1 demo kit: 24 groups, 30 students per group, 8 permanent + 2 vacataires,
      6 modules (1 uncounted), 3 indebted students, absence history, Ramadan grid and sessions.
- [x] Add the 12 typed demo rooms (1 maintenance) and several unattributed rooms for the Doyen.
- [ ] Align the remaining seed kit: 8 faculties and the 5 starting conflicts.
- [x] E-04 proposals and E-05 conflict report (`POST /api/sessions/proposals`,
      `GET /api/timetable/conflicts`, `SessionForm`, `TimetablePage`).
- [ ] Add an explicit R13 REST mock with its OpenAPI contract (maintenance refusal already exists).
- [x] Room attribution (C-02) for the Doyen with motive and audit; A3 read-only view.
- [x] A3 editions D-01/D-02 and room occupancy D-04 (`editions/*`, `GET /api/rooms/:id/occupancy`).
- [x] N1 screens: `/app/voeux` (M0) and `/app/editions` (D-01→D-05); TB-02, TB-03 and TB-04 cards
      in `GET /api/dashboard` and `DashboardPage`.
- [ ] Deploy to Vercel and set `BETTER_AUTH_URL` / `WEB_ORIGIN` to the public URL.
- [ ] Commit the R2 Pédagogie implementation.
- [ ] Create a dedicated Neon test branch and point Playwright at it.
- [ ] Review whether Staff should receive attendance/material read permissions.
- [ ] Consider a minimal N1 → N2 → N3 request workflow after the hackathon.
- [ ] Implement PROGRES absence synchronization when a real/mock write contract exists (not faked).
- [ ] Vercel: WebSocket is unavailable on serverless functions; the client falls back to REST polling.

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
- Avatars are fixed by the seed/administration. No role may upload or change `user.image`; both the
  profile route and Better Auth updates refuse it.
- Students log in with a unique text registration number mapped to `matricule@students.local`.
- Conflict safety is enforced by PostgreSQL exclusion constraints, not only by the service.
- Sessions are dated rows; there is no stored recurrence model. Students only see published rows.
- Absence rate = unjustified absences / recorded sessions; accepted justifications are excluded.
- Module thresholds are stored in `course.absence_threshold`; alerts fire once per student/module.
- QR tokens expire after two minutes and only the authenticated student can be checked in.
- E-mail notifications are opt-in. Students declare a contact address (the internal `@students.local`
  alias is never used), stored in `notification_preference.contact_email` and not verified.
- Materials are versioned immutably; binaries stay in the private `uploads` bucket.
- Access is authorized from the server-side session; client-supplied role/group ids are not trusted.
- No 3-day justification deadline: the reference PDF does not define one.
- A2 (Teacher) reads only its own assignments, sessions, absences, notifications and documents.
  N1 actions (campaigns, assignments, settings, absence decisions) have API support and a dedicated
  UI at `/app/voeux`.
- Teacher absence statuses: `DECLARED`, `PRESUMED`, `REGULARIZATION_SUBMITTED`, `CONFIRMED`, `LIFTED`.
- P-09 (printable attendance sheet) is a documented team decision for A2; P-10 and B-02 are **not**
  granted to A2.
- TD/TP weights and reference workload are nullable and displayed as “non configuré” until N1 sets
  them; no invented defaults.
- Offline attendance sync only inserts missing records, never overwrites; corrections go through the
  audited manual path.
- `packages/shared` does not exist yet; keep contracts in each app until a real shared need appears.
- The reference CDC defines six profiles (A1, A2, A3, N1, N2, N3). The code maps them to
  `STUDENT`, `TEACHER`, `STAFF`, `CHEF_DE_DEPARTEMENT`, `DOYEN`, `RECTORAT`. The `N4` column of the
  RBAC matrix is `✗` everywhere and undefined in §3, so it is out of scope.
- Justifications are visible to the owner and the Chef de département (N1) only. The Doyen (N2) keeps
  aggregated attendance indicators but cannot list, decide or download justifications.
- `GET /api/dashboard` is the shared N1/N2/N3 indicator endpoint (TB-01, TB-06). The Chef is scoped
  to their department; Doyen and Rectorat see all departments.
- The demo kit uses 30 students per group. Extra students are roster rows without Better Auth
  accounts; only the named demo accounts can sign in.
- Role specifications are split per role in `docs/roles/`; do not duplicate the RBAC matrix, RG table
  or notification matrix in role files — reference `00-index.md`.
- Theme is UI-only: `pui.theme` in `localStorage` (`light`/`dark`/`system`), applied before first
  paint; never stored server-side. `system` follows `prefers-color-scheme`. The `dark` value renders
  a true neutral black (`0 0% 0%`) labelled « Noir ».
- Session creation refuses a teacher without a validated assignment for the course/type/group
  (`409 TEACHER_NOT_ASSIGNED`) and returns RG-08 `warnings`; the teacher picker is not filtered.
- Session room capacity (RG-07) counts the home group **plus** active indebted students registered
  for the same module/group (RG-21). An undersized room is blocking (`409 ROOM_CAPACITY`).
  `GET /api/rooms/available` returns the headcount, debt share, busy flags and free compatible
  rooms; `SessionForm` displays them and lets the Chef pick one.
- The teaching week is Saturday–Thursday (Friday only is non-instructional). The Chef de département
  sets each session's start/end time freely; the Doyen and automatic actions keep the shared grid.
- Replacement dated sessions count in the replacement teacher's RG-15 workload (AE-06).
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

- `npm run typecheck`, `npm run build` pass; production build has no TS errors.
- Migrations `0002`–`0006` applied; `class_session` has the three exclusion constraints.
- `GET /health` returns `200`.
- Doyen sign-in with `Doyen@gmail.com` / `Doyen` works; student sign-in with `12345` / `Lina` works.
- Demo seed created 20 sessions (plus live/debt/history/make-up), attendance records, 5 materials,
  exams with multi-room assignment, an active debt with overlap, and a confirmed exclusion PDF.
- `npm run test:api` passes 29/29 tests; `npm run test:e2e` passes 6/6 tests; i18n/RTL passes 2/2.
- 2026-12-05: `npm run test:api` passes 30/30 (1 QR test skipped because the seed was run on a
  Saturday); `npm run test:e2e` passes 6/6; `npm run typecheck`, `npm run build` and
  `npm run format:check` pass. New API assertions cover the time grid, Friday, holiday and off-grid
  rejection.
- 2026-12-05 (A1 completion): migration `0009` applied. `npm run test:api` passes 30/31 (1 QR test
  skipped on Saturday), `npm run test:e2e` passes 7/7 and i18n/RTL 2/2. New API and E2E assertions
  cover the student e-mail address, opt-in, invalid address, missing address and cross-student
  isolation.
- 2026-12-05 seed kit check: Sami 4 absences / 4 counted (INF301), Imane 5/5, Anis 6/6, Rania 7/0
  (INF304 uncounted), Walid 6 total / 3 counted (3 CM not counted in INF303). 45 sessions, 3 debts,
  only Yasmine's debt overlaps.
- 2026-12-05 (N3/dashboard/privacy/kit): `RECTORAT` role and calendar CRUD, `GET /api/dashboard`
  (N1/N2/N3), N1 justification privacy, 24 groups, 8 permanent + 2 vacataires, 30 students per
  group, Ramadan grids and 3 February sessions. `npm run test:api` passes 36/37 (1 QR skipped on
  Saturday), `npm run test:e2e` passes 11/11 and i18n/RTL 2/2. `typecheck`, `build` and
  `format:check` pass.
- 2026-12-05 e-mail capture: with a local capture server (`RESEND_API_URL`), a session move produced
  a captured Resend payload for `lina.smoke@example.test`:
  `{"subject":"Séance déplacée","text":"La séance Développement Web est déplacée au mar. 12 janv., 08:00 (salle B12)."}`
  The real Resend endpoint still requires `RESEND_API_KEY`, `EMAIL_FROM` and a verified sender.
- A2 permissions were checked: other teacher’s sheet/absence `403`, N1 lists `403`, vacataire
  preference `403`, teacher PDFs/iCal limited to own data.
- Playwright global timeout is 60 s because suites use a remote Neon branch.
- QR: token TTL ≤ 20 s, valid scan returns `PRESENT`/`QR`, duplicate scan returns
  `ALREADY_RECORDED`, unknown token returns `INVALID_QR_CODE`, non-enrolled student is refused.
- Justification: deadline rejection, student reason, real-time `JUSTIFICATION_SUBMITTED`, N1
  acceptance and counter recalculation were exercised through the API and a real WebSocket.
- Threshold: INF302 has 7 counted absences for a threshold of 5, producing WARNING and EXCEEDED
  alerts and notifications.
- Decision: private PDF download, public code verification and cross-student denial were tested.
- Debt: 12346 has an overlapping INF303 debt session, chooses it, and the choice is persisted.
- iCal export returns a valid `text/calendar` document with sessions and exams.
- Avatar test confirms distinct HTTPS portraits per role, `403 AVATAR_READ_ONLY`, Better Auth
  `image` update refusal and an unchanged image; the Profile page exposes no file input.
- Teacher material upload/version/download was exercised manually against Neon Object Storage.
- 2026-12-05 (theme + A2 gaps): `npm run typecheck`, `npm run build` and `npm run format:check` pass.
  `npm run test:api` passes 39/40 (1 QR test skipped on Saturday), browser E2E 11/11, i18n/RTL 2/2
  and the new theme test 1/1. New API assertions cover `TEACHER_NOT_ASSIGNED`, RG-08 warnings on the
  fifth same-day session, and the AE-06 replacement workload.
- 2026-12-05 (black theme + e-mail preferences): `npm run typecheck` and `npm run format:check` pass;
  the student e-mail E2E test and the theme test pass. The theme test asserts a `rgb(0, 0, 0)` body
  background in dark mode; the E2E test enables, reloads and disables the e-mail opt-in without a
  Resend key configured.
- 2026-12-05 (e-mail réel): Resend accepted a real send (`200`) to `rezigabderahmane@gmail.com` from
  `onboarding@resend.dev`. The full path was exercised for `demo-student`: preference lookup
  (`emailEnabled: true`, `contactEmail`), `app_notification` insert and actual Resend delivery; the
  test notification was then deleted. Empty `RESEND_API_KEY` / `EMAIL_FROM` were verified to disable
  the channel without breaking startup. A capture server still matches the Resend payload
  (`from`, `to`, `subject`, `text`). The API preference test now snapshots and restores the account's
  declared address in a `try/finally`; it passes against the running server and Lina's real address
  survives the run. Running the whole API suite with the live key can still deliver a few real
  notifications; use `RESEND_API_URL` with a capture server to avoid that.
- 2026-12-05 (Saturday–Thursday + Chef times): `npm run typecheck`, `npm run build` and
  `npm run format:check` pass; `npm run test:api` passes 41/41 (the QR test now runs on Saturday),
  and browser E2E/i18n/theme pass 14/14. The API covers Saturday as a teaching day, Friday still
  refused, free off-grid Chef times accepted, and a deterministic teacher-conflict case. The seed
  adds a recent counted absence for the justification workflow and a past Mathematics session so the
  global dashboard still lists both departments.

- 2026-12-05 (N1 MVP): `npm run typecheck`, `npm run build` and Prettier (`backend/src`,
  `frontend/src`) pass. `npm run test:api` passes **57/57** after a reseed; the browser E2E suite
  passes **15/15** (`E2E_NO_SEED=1` on the freshly seeded branch). New API coverage: campaign admin,
  proposal + validation, settings, E-04/E-05, D-03/D-05 PDFs, D-04 occupancy, the new dashboard
  blocks, and the debt-aware capacity rule (`ROOM_CAPACITY`, `GET /api/rooms/available`). The
  pre-existing EMD test now targets `demo-exam-inf301` so leftover ad-hoc EMDs cannot make it flaky.
  Note: `npm run format:check` still warns about the untracked `.tmp-lang.mjs`, which is outside
  `backend/src`/`frontend/src` and was not touched.

Known gaps:

- A2: the session teacher picker still lists every active teacher even though the API refuses
  unassigned ones.
- A2: B-02 (material deposit) and P-10 (group report) are not granted; P-12 stays blocked without a
  PROGRES write contract.
- The network to Neon can be intermittent; the seed may need one retry.
- Playwright currently runs against the development database, not a dedicated test branch; the
  global setup reseeds it only when the API is localhost.
- The N1 → N2 → N3 validation workflow is not implemented; only the N1 Chef review is available.
  The Student-facing W4 decision view is implemented, but the N1/N2 proposal/confirmation screens
  are out of scope.
- E-08 dated-session generation is not implemented; the Ramadan sessions in the seed are dated rows,
  not generated from a weekly template. R13 has no standalone REST mock/OpenAPI contract (the
  maintenance refusal and room checks are internal). The seed still lacks the 8-faculty reference and
  the 5 intentional starting conflicts.
- PROGRES grades are synthetic demo data, not a real integration. Finalized-absence synchronization
  has no real/mock PROGRES write contract and is not faked.
- Enrolled modules are derived from the group's planned sessions and active debts, not from a
  separate PROGRES enrollment table.
- WebSockets work locally/self-hosted; Vercel serverless functions fall back to REST polling.
- E-mail notifications use Resend (`RESEND_API_KEY`, `EMAIL_FROM`). The key is set locally and in
  Vercel, but the live deployment only picks it up after a redeploy; local `.env.local` changes need
  an API restart (the dev watcher restarts automatically). Student addresses are self-declared and
  not verified by a confirmation e-mail.
- The camera scanner requires localhost or HTTPS; manual token entry is available as fallback.
