# Padel

A multi-user website for recording padel matches, confirming results with the other players, and tracking statistics per duo and per player.

It grows out of a one-page padel game counter and turns it into a real app: sign in with Google, Microsoft or another OpenID Connect account, enter match results after play, let the other players approve them, and see global and group rankings.

## Status

Milestone M0 (scaffold) is in place: the app runs, has a health check and ships as a Docker image. The full specification is in [docs/design.md](docs/design.md), and the work follows its milestones (section 15), one pull request per milestone.

## Stack

TypeScript, Next.js (App Router), Better Auth, Postgres, Drizzle, shipped as a portable Docker image with a Postgres container.

## Local development

Needs Node 22, pnpm and Docker.

```sh
pnpm install
docker compose -f docker-compose.dev.yml up -d
cp .env.example .env
pnpm db:migrate
pnpm dev
```

Open http://localhost:3000. `GET /api/health` returns `{"ok":true,"db":true}` when the database is reachable. See [CLAUDE.md](CLAUDE.md) for all commands.

## Docker image

CI builds `ghcr.io/jorgentol/padel` for amd64 and arm64 on every push to `main` (tag `latest`) and on `v*` tags. The container runs database migrations on start, then the Next.js server on port 3000. [docker-compose.yml](docker-compose.yml) is a production example with Postgres and daily backups.

## Deployment

Production runs at https://padel.jorgentol.com. Deployment steps will be added to this README in milestone M6.
