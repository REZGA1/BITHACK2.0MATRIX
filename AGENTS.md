# AGENTS.md — Generic Hackathon Engineering Rules

> **Purpose:** a reusable technical baseline for a future hackathon. This file is NOT a specification for a particular product.
> These rules apply to AI agents and human contributors. Read this file before changing code.
> **Before the project brief exists:** prepare the foundation and build only a neutral Login screen. Never invent the product.

## 1. Context and non-negotiable rules

- Team: about 4 people; one experienced programmer, others have limited programming experience.
- Duration: 3 days. AI assists, but the experienced programmer owns technical decisions and reviews important changes.
- Prioritize a working, understandable MVP over architectural perfection.
- Use the simplest solution that meets the real requirements.
- Do not add dependencies, layers, patterns, services or infrastructure without a clear need and approval.
- Do not change the agreed stack or architecture without approval.
- Do not invent requirements, claim unverified success, or hide failing checks.

**Decision rule:** prefer the solution that is correct, secure, easy for this team to understand, quick to implement, and easy to test/change.

## 2. Scope before the hackathon

Before the product brief is provided, AI may:

1. Set up the generic Monorepo and TypeScript configuration.
2. Configure the agreed frontend/backend tooling.
3. Prepare a minimal frontend and backend structure.
4. Build **one neutral Login screen**.
5. Add a simple backend health endpoint.
6. Prepare generic database/auth integration setup, including the approved private Neon Object Storage bucket, only to the level explicitly requested.
7. Add environment-variable examples, basic scripts and short documentation.

**Do not build:** product-specific pages, dashboards, entities, database tables, API endpoints, roles, permissions, workflows, fake business data or other features that depend on unknown requirements.

### Login screen only

Build a responsive, neutral email/password Login screen using React, Tailwind CSS and shadcn/ui. It may have:
- Email and password fields.
- Password show/hide control.
- Submit button.
- Basic validation and clear loading/error states.

Do not add sign-up, password recovery, email-verification screens, social login, branding, navigation or post-login product pages unless requested.

State clearly whether the form is UI-only or connected to real Better Auth authentication. Never pretend a visual form is functional, invent credentials, or silently mock a successful login.

## 3. Agreed stack

### Frontend

| Purpose | Technology | Rule |
|---|---|---|
| Language | TypeScript | Use strict typing; do not use `any` to bypass errors |
| UI | React | Function components and hooks |
| Styling | Tailwind CSS | Layout and styling |
| Components | shadcn/ui | Do not add another UI kit |
| Client state | Zustand | Only genuinely shared state; local state stays in React |
| Validation | Zod | Frontend validation does not replace backend validation |
| Routing | React Router | Add only required routes |
| HTTP | Axios | One configured client for ordinary application REST APIs |
| Formatting | Prettier | Use consistently |

- Configure one Axios client with a central base URL and shared settings.
- Use the Better Auth client/integration for Better Auth sign-in/session actions; do not recreate those calls with custom Axios code.
- Do not add another state-management or data-fetching library without approval.

### Backend

| Purpose | Technology | Rule |
|---|---|---|
| Runtime | Node.js | Use the one Node version pinned for the team |
| Version manager | NVM | `nvm` on Fedora/Linux; `nvm-windows` on Windows |
| Language | TypeScript | Keep backend typed |
| HTTP | Express | One API application |
| API style | REST | Resource-oriented endpoints |
| Authentication | Better Auth | Do not implement auth internals yourself |
| Database | Neon PostgreSQL | Separate dev/test/prod environments |
| Object storage | Neon Object Storage | S3-compatible storage for uploaded files; use the private `uploads` bucket by default |
| ORM | Drizzle ORM | Application database access |
| Migrations | Drizzle Kit | Version migration files in Git |
| Validation | Zod | Validate body, params and query |
| Email | Resend | Only for email flows actually required |

### Testing and data tools

| Purpose | Tool | Use |
|---|---|---|
| Unit tests | Vitest | Non-trivial business logic/utilities only |
| API integration | Playwright `APIRequestContext` | Important API endpoints |
| Browser E2E | Playwright Test | Main user journey |
| Fake data | Faker.js (`@faker-js/faker`) | Synthetic test/development data |
| Load testing | Artillery | Optional; only after core behavior is stable |

Do not install/run every tool simply because it is listed.

## 4. Node.js version and cross-platform setup

The team uses different operating systems. Keep the Node.js runtime consistent without Docker.

### One exact Node.js version

- At repository setup, choose one supported **LTS** Node.js release that is compatible with the selected libraries.
- Prefer a mature LTS line over the newest non-LTS release. Confirm compatibility before selecting it.
- Pin the exact version (for example, `24.x.y`, not `latest` or `lts/*`) in the repository's `.nvmrc`.
- Put the same version in `package.json` under `engines.node`.
- All team members must use that exact version. Do not let each computer use a different "latest" release.
- Also verify `npm -v`; use the npm version bundled with the selected Node release unless the team explicitly agrees otherwise.
- Commit `.nvmrc`, `package.json` and the single package lockfile.

### Fedora / Linux

Use the standard `nvm` project (`nvm-sh`):
1. Install `nvm` using its official installation instructions.
2. From the repository root, run `nvm install <pinned-version>`.
3. Run `nvm use <pinned-version>`.
4. Verify `node -v` and `npm -v`.

The standard `nvm` supports reading `.nvmrc` with `nvm install` / `nvm use` when run from the project directory.

### Windows

Use **nvm-windows**, which is a separate Windows implementation. It is similar to, but not identical to, the Linux/macOS `nvm`.

1. Install nvm-windows using its official instructions.
2. Read the exact version from the repository's `.nvmrc`.
3. In a terminal with the required permissions, run:
   - `nvm install <pinned-version>`
   - `nvm use <pinned-version>`
4. Verify `node -v` and `npm -v`.

NVM for Windows is a separate project and its per-directory pinning features depend on the installed version. For the simplest predictable team workflow, read the exact version from `.nvmrc` and select that version explicitly with the commands above; use automatic pinning only if the installed version documents and supports it.

### Cross-platform rules

- Use the same Node.js version, npm version and package lockfile across the team.
- Use `npm ci` to install exactly what the committed lockfile describes. Do not mix `npm install` and other package managers during team setup.
- Do not commit `node_modules`.
- Do not copy `node_modules` between Linux and Windows. Each member installs dependencies on their own OS.
- Prefer npm scripts and Node.js scripts over OS-specific shell commands.
- Avoid Linux-only commands in setup instructions that Windows teammates must run.
- Keep file and import paths compatible with Linux's case-sensitive filesystem. Import filename casing must exactly match the real filename.
- Do not introduce Docker, Docker Compose, Podman or containers for this 3-day hackathon.

## 5. No Docker: local development model

- Run the React app and Express API directly on each developer's machine using Node.js and npm scripts.
- Use Neon as the hosted PostgreSQL database; do not require each teammate to install PostgreSQL locally.
- Use Neon Object Storage as the hosted file store; do not require a local S3-compatible storage service.
- Keep development, test and production database/storage environments separate. Use a dedicated test branch/bucket rather than testing against production storage.
- Store database and object-storage connection details/credentials in local backend `.env` files; never commit real values.
- Document the required ports and frontend API URL in `.env.example` / `README.md`.
- Do not add local services or infrastructure unless a confirmed project requirement needs them.

## 6. Architecture

Use these approaches together:

- **Monorepo:** frontend, backend and genuinely shared code in one repository.
- **Modular Monolith:** one backend application organised by feature; no microservices.
- **Layered Architecture:** separate HTTP handling, business logic and data access.
- **Repository Pattern:** isolate database access behind repositories where a feature needs persistence.

### Backend request flow

```text
Request -> Route -> Middleware -> Controller -> Service
        -> Repository -> Drizzle -> Neon PostgreSQL -> Response
```

Validation runs at the API boundary before untrusted input reaches business logic.

### Responsibilities

| Component | Responsibility |
|---|---|
| Routes | Map HTTP paths/methods to middleware and controllers |
| Middleware | Authentication, authorization, validation and other shared request processing |
| Controllers | Read HTTP input, call services, return HTTP responses |
| Services | Application/business rules and operation coordination |
| Repositories | Read/write application data using Drizzle |
| Database | Drizzle client, schema and migration setup |
| Validation | Zod schemas for untrusted input |
| Error handler | Consistent HTTP error responses |
| Config | Read and validate environment variables |
| Bootstrap | Create Express app, register middleware/routes and start server |

Rules:
- Routes contain no business logic or database queries.
- Controllers contain no business rules and do not call Drizzle directly.
- Services do not depend on Express request/response objects.
- Repositories do not decide HTTP status codes.
- Services call repositories; controllers call services.
- These are responsibilities, not a requirement for a class/file per tiny function.
- Do not create `BaseRepository`, a custom DI container, CQRS, Event Bus or a separate Domain Layer without a real requirement.

### Modular structure

Create a module only when a real feature is known. A module may contain:

```text
modules/<feature>/
  <feature>.routes.ts
  <feature>.controller.ts
  <feature>.service.ts
  <feature>.repository.ts
  <feature>.schema.ts
```

Do not create empty or hypothetical modules before the brief exists.

## 7. Monorepo and shared code

Recommended baseline:

```text
repository/
  apps/
    web/
    api/
  packages/
    shared/
  docs/
  AGENTS.md
  README.md
```

- `apps/web`: frontend only.
- `apps/api`: Express, Better Auth server setup, database access and backend code.
- `packages/shared`: only contracts/types/Zod schemas genuinely used by both apps.
- Never put secrets, database clients, repositories or Better Auth server configuration in `shared`.
- Do not create shared code just to fill the folder.
- Use one package manager and one lockfile. For a new repository with no selected manager, use npm Workspaces.
- Use TypeScript throughout.

### Import aliases

- Use `@/` for frontend source imports instead of long relative paths.
- Configure it consistently in TypeScript, Vite and the test runner.
- `tsconfig` path aliases do not automatically work in Node.js at runtime.
- For backend code, use relative imports unless a runtime-compatible alias has been configured and tested.

## 8. Authentication, session refresh and browser storage

### Better Auth owns authentication and sessions

- Use the official Better Auth integration for the installed Express version and the supported Drizzle/PostgreSQL adapter.
- Let Better Auth handle passwords, sessions, session cookies and session renewal. Do not implement these mechanisms yourself.
- Do not invent sign-up, password reset, verification, social login, roles or permissions before requirements are known.
- Verify sessions on the server before allowing access to protected endpoints.
- Authentication = who is signed in; authorization = what that user may access. Implement authorization rules only when required.
- Never trust a user ID or role supplied by the browser without server verification.

### Session refresh

- Use Better Auth's built-in session expiration and refresh behavior.
- Keep the library's normal database-backed session behavior unless a real requirement justifies changing it.
- Do not create a custom refresh-token flow, refresh endpoint, timer or token rotation system.
- Do not store or manually refresh session tokens in frontend code.
- Change session lifetime settings (such as `expiresIn` / `updateAge`) only when the product requirements require it and the experienced programmer approves.
- Do not enable optional cookie session caching by default for this simple setup. It adds behavior that is not needed for the initial Login foundation.

### Cookies — sensitive authentication data

- Better Auth must manage its own session cookie. Do not read, write or manually construct the session cookie in frontend code.
- Use the secure cookie settings supported by Better Auth. In production, cookies must use `HttpOnly` and `Secure`; use an appropriate `SameSite` setting (Better Auth's documented default is `Lax`).
- Production authentication must run over HTTPS.
- Do not expose session identifiers, access tokens, refresh tokens or credentials to JavaScript.
- Do not put authentication tokens or session IDs in `localStorage`, `sessionStorage`, Zustand persistence or browser-readable storage.
- If frontend and API use different origins, configure the exact trusted origin, credentialed CORS and the Better Auth client according to the official integration. Never use `Access-Control-Allow-Origin: *` with credentials.
- Follow Better Auth's CSRF/origin protections; do not disable them to make a request work.

### LocalStorage and sessionStorage — non-sensitive UI data only

Use `localStorage` only for harmless preferences that are acceptable to persist, for example:
- Theme preference.
- Language preference.
- Simple UI preferences (such as a dismissed non-sensitive hint).

Use `sessionStorage` for temporary, non-sensitive UI state that should disappear when the tab/session ends.

Never store:
- Passwords or credentials.
- Session IDs, access tokens, refresh tokens or JWTs.
- API secrets.
- Sensitive personal information.
- Private application data that the user must be authenticated/authorized to access.

Treat browser storage as readable and modifiable by JavaScript. Validate data read from it; never trust it for authorization or security decisions.

## 9. Resend and email

- Use Resend only when a required flow needs email (for example, verification or password reset).
- Keep the API key on the backend; never expose it to the browser.
- Mock email delivery in tests. Do not send real emails from automated tests.
- Do not build an email queue/notification system unless required.

## 10. Neon PostgreSQL, Drizzle and Object Storage

- Neon is PostgreSQL; Drizzle ORM handles application database queries; Drizzle Kit manages migrations.
- Do not invent product tables before the brief. Add Better Auth tables only as part of the approved auth setup.
- Keep schema and migration files in the backend and commit migrations to Git.
- For shared/staging/production environments, generate migration files, review them, then apply them. Do not replace versioned migrations with schema push.
- Keep development, test and production databases separate.
- Never run destructive migrations against important data without human approval and a recovery plan.
- Choose the Neon/Drizzle driver based on the actual Node.js runtime and transaction requirements; verify compatibility rather than guessing.

### Neon Object Storage

- Use Neon Object Storage for binary files uploaded or generated by the application when the product requirements call for them. It is S3-compatible; it is separate from PostgreSQL and does not replace the database.
- The approved baseline bucket is named `uploads` and must remain `private` by default. Do not create extra buckets or change visibility without a real requirement and approval.
- A `private` bucket requires authenticated storage access. Do not make the `uploads` bucket public merely because some files may eventually appear in the UI. For intentionally public assets, decide on a separate `public_read` bucket only after the product requirements are known.
- Store file contents in Object Storage. Store only the relevant metadata and object key/reference in PostgreSQL; do not store file binaries in ordinary database rows. Create application tables only after the product brief defines the required file records.
- Access Object Storage from the backend, not directly with permanent storage credentials from the browser. Keep the endpoint, region, access key ID and secret access key in backend environment variables. Never put them in `VITE_*` variables or expose them to client-side code.
- Use credentials with the minimum required scopes: `storage:write` for server-side upload workflows (Neon documents that this scope includes read access), and `storage:read` for read-only access. Keep credentials branch-scoped and use the matching branch endpoint for each environment.
- Generate short-lived presigned URLs on the backend only when a real browser upload/download flow requires them. Authenticate and authorize the user, validate file type/size and ownership, and restrict the object key before issuing a URL. A presigned URL is temporary access, not a replacement for application authorization.
- Neon Object Storage is S3-compatible, not a promise of complete feature parity with every S3 feature. Verify Neon compatibility before relying on an S3 operation. When using the AWS SDK for JavaScript, configure the Neon endpoint and region and enable path-style addressing (`forcePathStyle: true`) as required by Neon.
- Neon Object Storage is currently available in AWS US East (Ohio), AWS US East (N. Virginia), AWS Europe (Frankfurt) and AWS Asia Pacific (Singapore). Confirm current regional availability before creating a project; the selected Frankfurt region is supported by the current Neon documentation.
- Do not implement upload routes, download routes, file UI or extra storage abstractions before the brief defines the actual workflow. Preparing the bucket and secure configuration does not authorize inventing product features.

## 11. REST API conventions

For custom application endpoints:
- Use a consistent prefix such as `/api`, resource-oriented paths and correct HTTP methods.
- Use appropriate status codes (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `500` as applicable).
- Validate request body, path parameters and query parameters with Zod.
- Return only fields the caller may access; do not expose raw database rows by default.
- Never expose stack traces, SQL details, credentials or internal exception messages.

Use one consistent response shape:

```ts
// Success
{ success: true, data: { /* response data */ } }

// Error
{
  success: false,
  error: { code: "VALIDATION_ERROR", message: "The request is invalid" }
}
```

Do not wrap or modify Better Auth's own responses; Better Auth owns its authentication endpoints. Document only endpoints that actually exist.

## 12. Configuration and code quality

- Load backend environment variables through one config module and validate required values at startup.
- Keep `.env` out of Git; provide `.env.example` with safe placeholders.
- Never commit API keys, auth secrets, database credentials, Neon Object Storage credentials or real user data.
- Keep the Neon Object Storage endpoint, region, access key ID and secret access key in backend-only environment variables (for example, the Neon `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` values). Use placeholders only in `.env.example`.
- Never expose server secrets through frontend variables.
- Use one centralized Express error handler for application routes.
- Do not leak internal error details to API clients.
- Use Prettier for formatting. Provide format/check scripts.
- Do not reformat unrelated files during a small task.

For cross-origin cookie-based requests, configure exact trusted origins and credential handling correctly. Never combine credentialed CORS with a wildcard origin.

## 13. Testing rules

Testing should protect important behavior, not maximize coverage.

- **Vitest / Unit:** only non-trivial business logic or utilities; no need to test every trivial pass-through.
- **Playwright APIRequestContext / API integration:** test critical endpoints, status codes, response shapes, validation failures, authentication behavior and important database effects.
- **Playwright Test / E2E:** test the main browser journey, especially Login once connected to real authentication. Keep the suite small and reliable.
- Use a separate test database/environment and a separate Neon Object Storage test branch/bucket. Never test against production data or production files.
- When file upload/download is implemented, test allowed and denied access, file validation, ownership checks and the important storage/database effects with small synthetic files.
- Keep tests deterministic and do not depend on real email delivery.
- Do not aim for 100% coverage during a 3-day hackathon.

### Faker.js

- Generate synthetic development/test data only; never use real people's personal data.
- Use a fixed seed when reproducible data is needed.
- Start with a small dataset; generate large volumes only for a specific test.
- Keep seed scripts separate from application startup.
- Never send generated email addresses to real recipients.

### Artillery

- Optional and lower priority than functional correctness.
- Test only an environment owned or authorized by the team.
- Start with a small baseline; increase virtual users gradually.
- Measure response time (including p95/p99 where available), throughput and error rate.
- Do not start with thousands of simulated users without a reason.
- Never run aggressive load tests against production or third-party systems.
- Record the environment, test profile and results. Results apply only to the tested workload/environment.

### Minimum verification

- [ ] All teammates use the pinned Node.js and npm versions.
- [ ] `npm ci` completes from the committed lockfile.
- [ ] Frontend and backend start on Fedora and Windows.
- [ ] TypeScript checks pass.
- [ ] Prettier check passes.
- [ ] `/health` responds successfully.
- [ ] Database connection/migrations work when database setup is in scope.
- [ ] Login UI renders and validates input.
- [ ] If connected to real authentication, valid and invalid sign-in behavior is checked.
- [ ] Critical API integration and browser E2E tests pass, or remaining gaps are documented.

## 14. AI execution rules

### Before coding
1. Read this file and relevant README/docs.
2. Inspect the repository and installed package versions.
3. Identify the exact task and files likely to change.
4. Check current official documentation when versions/integration details matter.
5. State assumptions for any unclear low-risk detail.

### While coding
- Implement only the requested task.
- Never invent product requirements.
- Do not add dependencies, upgrade packages or change architecture without approval from the experienced programmer.
- Reuse the agreed stack and existing code.
- Prefer small, readable changes over rewrites.
- Do not add speculative abstractions, empty layers or duplicate utilities.
- Do not disable TypeScript, validation or tests to hide errors.
- Do not hardcode secrets or credentials.
- Do not run destructive commands/database operations without human approval.
- Do not modify lockfiles manually or edit unrelated files.
- Do not introduce Docker or container configuration.

### After coding, report
1. What changed and which files changed.
2. Commands/checks actually run and their results.
3. Tests added/updated.
4. Assumptions, limitations and remaining work.

Never claim "tested", "working" or "production-ready" without evidence. If a decision affects security, data loss, architecture, auth or API contracts, ask the experienced programmer instead of guessing.

## 15. Three-day team workflow

Suggested split:

| Person | Main responsibility |
|---|---|
| Experienced programmer | Architecture, backend/auth/database decisions, review and integration |
| Teammate 2 | UI implementation using agreed components/design |
| Teammate 3 | Manual test scenarios, bug reproduction and Playwright runs with guidance |
| Teammate 4 | Requirements notes, API docs, synthetic data and demo checklist |

Keep tasks small with clear acceptance criteria. Avoid two people/AI agents editing the same files simultaneously.

- **Before event:** prepare the generic repository, pin Node version, verify Fedora/Windows setup, run `npm ci`, verify frontend/backend start, prepare Login UI, document setup.
- **Day 1:** understand the brief, agree on MVP/user journey, identify only required modules, tables and endpoints.
- **Day 2:** implement the most important end-to-end flow, validation, auth and critical API tests.
- **Day 3:** freeze scope, fix critical bugs, run build/type/migration/tests, prepare demo data and fallback plan. Artillery is optional and only after the app is stable.

## 16. Documentation

Keep only useful documentation:
- `README.md`: prerequisites, Fedora/Windows setup, pinned Node version, environment variables and run commands.
- `AGENTS.md`: these rules.
- `docs/API.md`: implemented endpoints and request/response examples.
- `docs/decisions.md`: important technical decisions and short reasons.

Update docs when commands, API contracts or important decisions change. Do not create empty docs.

## 17. Avoid by default

Do not introduce microservices, CQRS, Event Sourcing, Domain Events/Event Bus, Kafka, RabbitMQ, Redis, custom DI containers, generic Base Repositories, complex DDD for simple CRUD, extra UI/state libraries, custom auth/session/refresh-token code, background job systems, Docker/Podman/Kubernetes, or 100% test coverage unless actual requirements justify them.

## 18. Official documentation references

Check the documentation for the installed versions; do not copy examples without checking compatibility.

- Node.js release schedule: https://nodejs.org/en/about/previous-releases
- NVM for Linux/macOS (`nvm-sh`): https://github.com/nvm-sh/nvm
- NVM for Windows: https://github.com/nvm-windows/nvm
- Better Auth / Express: https://better-auth.com/docs/integrations/express
- Better Auth / Drizzle: https://better-auth.com/docs/adapters/drizzle
- Better Auth / Cookies: https://better-auth.com/docs/concepts/cookies
- Better Auth / Sessions: https://better-auth.com/docs/concepts/session-management
- Drizzle / Neon: https://orm.drizzle.team/docs/get-started/neon-existing
- Drizzle Kit / migrations: https://orm.drizzle.team/docs/kit-overview
- Neon Object Storage / getting started: https://neon.com/docs/storage/get-started
- Neon Object Storage / authentication: https://neon.com/docs/storage/authentication
- Playwright / API testing: https://playwright.dev/docs/api-testing
- Faker.js: https://fakerjs.dev/guide/
- Artillery / load testing: https://www.artillery.io/docs/get-started/load-testing
- Prettier: https://prettier.io/docs/install
- OWASP / browser storage security: https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html

## 19. Initial instruction to the AI

Use this file as the repository's engineering rules.

**Before the hackathon brief is available:**
1. Inspect the repository and report its current state.
2. Set up only the agreed generic Monorepo foundation.
3. Pin one exact Node.js version and document the Fedora/Windows setup.
4. Create only the neutral Login screen described in Section 2.
5. Prepare the generic backend/shared structure and the approved private `uploads` bucket without inventing product features or upload workflows.
6. Verify setup on the available operating system(s) and report exact commands/results.
7. Stop. Do not create other product pages, entities, endpoints, tables or workflows.

**After the brief is provided:** read it, identify the actual MVP, then implement only the required features while continuing to follow this file.
