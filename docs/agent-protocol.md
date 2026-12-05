# Agent session protocol

Short, always-loaded rules for AI sessions in this repository. Keep this file short: every line here
costs tokens on every request. The full engineering baseline is in `AGENTS.md`.

1. Read `PROJECT_MEMORY.md` first (`npm run memory:check` and trust the cached summary when the token
   matches). Do not explore the repository before that.
2. Search, then read. Use `grep`/`glob` to locate the exact lines, then `read` with `offset`/`limit`.
   Never dump whole directories, `node_modules`, `dist`, `test-results` or `package-lock.json`.
3. Open only the files the task touches. One read per file; do not re-read a file after editing it.
4. Make the smallest change that satisfies the request. No refactoring, no new dependency, no new
   abstraction, no invented feature.
5. Report with file paths and line numbers, the commands you actually ran and their real result.
   No preamble, no restating the request, no unverified success claims.
6. Before finishing, run the narrowest check that proves the change (`npm run typecheck`,
   `npm run test:api`, `npm run build`, ...). Run the full suite only for cross-cutting changes.
7. If an ambiguity would change behaviour, security or data, ask one short question instead of guessing.
8. One task per session. Start a fresh session when you switch to an unrelated task.
