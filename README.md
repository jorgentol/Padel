# Padel

A multi-user website for recording padel matches, confirming results with the other players, and tracking statistics per duo and per player.

It grows out of a one-page padel game counter and turns it into a real app: sign in with Google, Microsoft or another OpenID Connect account, enter match results after play, let the other players approve them, and see global and group rankings.

## Status

All milestones of v1 are in place: login, entering matches with proper padel scoring, confirmation by the other players, guests and guest linking, stats and rankings per player and duo, MMR, private groups, an admin page and an installable app (PWA). The full specification is in [docs/design.md](docs/design.md), and the work follows its milestones (section 15), one pull request per milestone.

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

## Deployment (bearserv3, padel.jorgentol.com)

The server runs three containers from [docker-compose.yml](docker-compose.yml): the app (image from GHCR), Postgres, and a daily database backup. Any Linux box with Docker works; these steps assume bearserv3.

### 1. Install

```sh
mkdir -p ~/padel && cd ~/padel
curl -fsSLO https://raw.githubusercontent.com/jorgentol/padel/main/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/jorgentol/padel/main/.env.example
```

Edit `.env`:

| Variable | Value |
|---|---|
| `POSTGRES_PASSWORD` | a long random password (`openssl rand -hex 24`) |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://padel.jorgentol.com` |
| `ADMIN_EMAILS` | your own email (the admin page is at `/admin`) |
| `GOOGLE_*`, `MICROSOFT_*`, ... | see [Login providers](#login-providers) |
| `TZ` (optional) | `Europe/Amsterdam` is the default for "today" |

Leave `DATABASE_URL` as it is: docker-compose.yml builds it from `POSTGRES_PASSWORD`. Never set `ENABLE_DEV_LOGIN` here.

```sh
docker compose pull
docker compose up -d
docker compose logs -f app     # "migrate: database is up to date", then the server starts
curl http://127.0.0.1:3000/api/health   # {"ok":true,"db":true}
```

### 2. DNS and HTTPS

Point `padel.jorgentol.com` at bearserv3 (an `A`/`AAAA` record, a CNAME, or a Cloudflare Tunnel). The app listens on `127.0.0.1:3000`. Put your reverse proxy in front for TLS:

**Caddy** (Caddyfile):

```
padel.jorgentol.com {
	reverse_proxy 127.0.0.1:3000
}
```

**Nginx Proxy Manager**: new proxy host `padel.jorgentol.com` → `http://<bearserv3-ip>:3000`, request a Let's Encrypt certificate, force SSL. If NPM runs in Docker, change the app's port line to `"3000:3000"` or put both on one Docker network and use `http://app:3000` (see Traefik below).

**Traefik** (labels on the app service; remove its `ports:` and join Traefik's network):

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.padel.rule=Host(`padel.jorgentol.com`)
      - traefik.http.routers.padel.entrypoints=websecure
      - traefik.http.routers.padel.tls.certresolver=letsencrypt
      - traefik.http.services.padel.loadbalancer.server.port=3000
    networks: [default, traefik]
```

Then register the login redirect URIs (section above) with `https://padel.jorgentol.com`, sign in, and check that `/admin` works for your email.

### 3. Updates

Every merge to `main` publishes a new `latest` image. To update:

```sh
cd ~/padel && docker compose pull && docker compose up -d
```

Migrations run automatically when the app starts. Ratings (MMR) are rebuilt at startup too. Watchtower can automate updates if you like. To pin a version, use a `v*` tag instead of `latest`.

### 4. Backups and restore

The `backup` container writes a compressed `pg_dump` to `~/padel/backups` every day and keeps 7 daily and 4 weekly copies. Copy that folder to your usual backup target as well.

Restore a dump (this replaces the current data):

```sh
cd ~/padel
docker compose stop app
docker compose exec -T db psql -U padel -d postgres -c "DROP DATABASE padel WITH (FORCE)" -c "CREATE DATABASE padel OWNER padel"
gunzip -c backups/last/padel-latest.sql.gz | docker compose exec -T db psql -U padel -d padel
docker compose start app
```

### 5. Install on a phone

Open https://padel.jorgentol.com, then use **Add to Home Screen** (iPhone, Safari share menu) or **Install app** (Android, Chrome menu). It opens full screen like an app.
