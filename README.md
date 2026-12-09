# Padel

A multi-user website for recording padel matches, confirming results with the other players, and tracking statistics per duo and per player.

It grows out of a one-page padel game counter and turns it into a real app: sign in with Google, Microsoft or another OpenID Connect account, enter match results after play, let the other players approve them, and see global and group rankings.

## Status

Milestones M0 (scaffold), M1 (login and player profiles) and M2 (entering matches) are in place. The full specification is in [docs/design.md](docs/design.md), and the work follows its milestones (section 15), one pull request per milestone.

## Stack

TypeScript, Next.js (App Router), Better Auth, Postgres, Drizzle, shipped as a portable Docker image with a Postgres container.

## Test it on your own PC

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows, Mac or Linux) and git. No Node.js needed.

```sh
git clone https://github.com/jorgentol/padel.git
cd padel
docker compose -f docker-compose.local.yml up -d --build
```

The first build takes a few minutes. Then open http://localhost:3000, click **Sign in**, and use the **test login**: type any name (Elmer, Johan, ...) to sign in as that player. Use a second browser or a private window to be another player at the same time, for example to confirm a match.

- Stop: `docker compose -f docker-compose.local.yml down`
- Update after new changes: `git pull` and run the `up -d --build` command again
- Start over with an empty database: `docker compose -f docker-compose.local.yml down -v`

The test login is switched on by `ENABLE_DEV_LOGIN=1` in that file only. The server setup (`docker-compose.yml`) never has it.

## Local development

Needs Node 22, pnpm and Docker.

```sh
pnpm install
docker compose -f docker-compose.dev.yml up -d
cp .env.example .env.local   # set BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm db:migrate
pnpm dev
```

Open http://localhost:3000. Without real login providers, /login offers a test login by name in development. `GET /api/health` returns `{"ok":true,"db":true}` when the database is reachable. See [CLAUDE.md](CLAUDE.md) for all commands.

## Docker image

CI builds `ghcr.io/jorgentol/padel` for amd64 and arm64 on every push to `main` (tag `latest`) and on `v*` tags. The container runs database migrations on start, then the Next.js server on port 3000. [docker-compose.yml](docker-compose.yml) is a production example with Postgres and daily backups.

## Login providers

Each provider is switched on by setting its variables (see [.env.example](.env.example)). Register this redirect URI with the provider, using your public URL:

- Google ([Cloud Console](https://console.cloud.google.com/apis/credentials), OAuth client of type "Web application"): `https://padel.jorgentol.com/api/auth/callback/google`
- Microsoft ([Entra app registrations](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade), supported account types "any organizational directory and personal Microsoft accounts", platform "Web"): `https://padel.jorgentol.com/api/auth/callback/microsoft`
- Generic OIDC (Authentik, Authelia, Keycloak, ...): `https://padel.jorgentol.com/api/auth/callback/oidc`, with `OIDC_ISSUER` set to the issuer URL

`BETTER_AUTH_URL` must be the public URL (`https://padel.jorgentol.com`) and `BETTER_AUTH_SECRET` a random value. Put your own email in `ADMIN_EMAILS`.

## Deployment

Production runs at https://padel.jorgentol.com. Deployment steps will be added to this README in milestone M7.
