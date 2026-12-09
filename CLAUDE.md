# CLAUDE.md

## Source of truth

The design document is [docs/design.md](docs/design.md). Read it before starting any task and follow it. If something in the code or a request conflicts with it, ask, and update the design doc in the same pull request when a decision changes.

## How we work

- Build milestone by milestone, in the order of section 15 of the design doc. Each milestone ends in a working, deployable state.
- One branch and one pull request per milestone (or smaller), for review by Jorgen. Never push directly to `main`.
- Keep domain logic (`src/domain/`) as pure functions with full unit test coverage; everything else calls into it.
- TypeScript strict. No `any` without a comment explaining why.
- UI text goes through i18n (`src/i18n/nl.json`, `src/i18n/en.json`); Dutch is the default language.

## Commands

```sh
pnpm install
docker compose -f docker-compose.dev.yml up -d   # local Postgres on :5432
cp .env.example .env.local                      # then set BETTER_AUTH_SECRET
pnpm db:migrate        # apply migrations (src/db/migrations)
pnpm dev               # http://localhost:3000

pnpm lint              # ESLint
pnpm typecheck         # next typegen + tsc
pnpm test              # Vitest unit tests (tests/unit)
pnpm build             # production build (standalone output)

pnpm db:generate       # create a migration after changing src/db/schema.ts
docker build -t padel . && docker compose up -d   # production-like run
```

Run lint, typecheck and test before every commit; CI runs the same plus a Docker smoke test.

## Conventions

- Next.js 16 changes fast. Check `node_modules/next/dist/docs/` before using an API you are unsure of (see AGENTS.md).
- Cache Components is off on purpose (see design doc section 2). Pages are dynamic by default.
- Database access goes through `getDb()` in `src/db/index.ts`. Schema in `src/db/schema.ts`; never edit a committed migration, add a new one.
- Locale: cookie `locale`, else Accept-Language, else Dutch (`src/i18n/locale.ts`). Every new string goes in both `nl.json` and `en.json` (a test checks the keys match).
- Styling: theme variables and shared classes in `src/app/globals.css` (ported from the original app); page-specific styles in CSS modules.
- Auth: Better Auth (`src/lib/auth.ts`, created lazily by `getAuth()`). In pages and actions use `getCurrentUser()` / `requireUser()` from `src/lib/session.ts`; they also make sure the player profile exists. Admins come from `ADMIN_EMAILS` at runtime (`isAdminEmail`).
- Login without real providers: `pnpm dev` shows a test login on /login (name only). It is also enabled by `ENABLE_DEV_LOGIN=1`, which must never be set in production.
- Server actions live in `src/app/actions/`; validate every input with Zod.
- The repo is public: never commit `.env`, secrets, or real user data.
