# Padel Score website: design document

Written for Claude Code to implement. Owner: Jorgen. Date: 2026-12-09.
Starting point and visual reference: github.com/MDRobalo/Padel-score (single static page, localStorage only).

## 1. Goal

Turn the colleague's one-page padel game counter into a real multi-user website that runs in a portable container.
People sign in with an OpenID Connect account (Google, Microsoft, optionally Apple or any OIDC provider), record matches after play, have the other players confirm the result, and see statistics per duo (pair) and per individual player.

Production deployment: a self-hosted server, reachable at a public HTTPS URL (`https://padel.example.com` in the examples). The image must run anywhere Docker runs.

### Decisions from the interview

| Topic | Decision |
|---|---|
| Who can use it | Open sign-up for anyone with an OIDC login. One global ranking, plus optional private groups with their own leaderboards. |
| Partners | Rotating. Any four players can form a match; pairs are derived from each match. |
| Duo score | Everything a pair scored together across all matches they played as partners. |
| Individual score | The sum of all scoring of every duo the player was part of. Not tapped separately (this replaces the old app's separate per-player counter). |
| Entering results | After play. Any participant enters the four players and the set scores. Any number of matches can be added. |
| Confirmation | Other participants approve or propose an edit. A majority of players must agree. If nobody objects, the result auto-approves after 24 hours. |
| Scoring format | Proper padel sets: 6 games to a set (FIP rules, see section 6). |
| Hosting | Portable Docker image plus Postgres; self-hosted on a home server. |
| Stack | TypeScript full stack: Next.js, Better Auth, Postgres, Drizzle. |
| Repo | New repo. The colleague's app is inspiration and the base for look and feel; no import of old localStorage data. |

### Non-goals for v1

Live point-by-point scoring on court, court booking, payments, native mobile apps, email notifications (in-app only for v1). (An Elo-based MMR was added on 2026-12-09, see section 8a.)

## 2. Architecture

```
Browser (mobile first, PWA-capable)
   │ HTTPS
Reverse proxy on the server (Caddy/Traefik/NPM, TLS for padel.example.com)
   │ HTTP :3000
padel-app container (Next.js standalone server, Node 22 LTS)
   ├─ App Router pages (server components)
   ├─ Server actions + /api route handlers
   ├─ Better Auth (/api/auth/*)
   └─ Background sweeper (auto-approve every 5 min)
   │
postgres container (Postgres 17, named volume)
```

### Stack

- **Next.js (latest stable, App Router), TypeScript strict.** Cache Components (`cacheComponents`) is left off: almost every page is per-user and dynamic, and next-intl reads the locale from request headers in the root layout. Chosen over SvelteKit because it is the most widely used option, Claude Code is very fluent in it, and `output: "standalone"` gives a small self-contained container.
- **Better Auth** for login. Auth.js (NextAuth) was handed over to the Better Auth team in 2025 and is now mainly in maintenance; Better Auth is the recommended choice for new projects and supports Google, Microsoft, Apple and generic OIDC.
- **Postgres 17 + Drizzle ORM** with Drizzle Kit migrations. Better Auth has a Drizzle adapter.
- **Zod** for all input validation (shared between forms and server).
- **next-intl** for Dutch and English UI. Default from the browser's language; Dutch strings come from the original app.
- **Styling:** plain CSS (CSS modules + global variables) ported from the colleague's `style.css`, so the look stays the same. Fonts Barlow and Barlow Condensed self-hosted via `next/font` (no Google Fonts calls at runtime). Keep the light/dark theme that follows the device.
- **Tests:** Vitest (unit, domain logic), Playwright (end to end). pnpm as package manager.

### Repository layout

```
/src/app/            routes (see section 8)
/src/components/     UI components
/src/domain/         pure logic, no I/O: scoring.ts, confirmation.ts, stats.ts
/src/db/             schema.ts, queries/, migrations/
/src/lib/auth.ts     Better Auth config
/src/i18n/           nl.json, en.json
/tests/unit, /tests/e2e
Dockerfile, docker-compose.yml, docker-compose.dev.yml, .env.example, CLAUDE.md
```

Keep the domain logic in `/src/domain` as pure functions with full unit test coverage; everything else calls into it.

## 3. Authentication

- Providers, each enabled only when its env vars are set:
  - Google (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`)
  - Microsoft Entra ID, personal and work accounts (`MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, tenant `common`)
  - Apple (optional; needs a paid Apple Developer account)
  - Generic OIDC (`OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_NAME`), e.g. for a self-hosted Authentik/Authelia/Keycloak
- No passwords stored. Sessions are database-backed with httpOnly, Secure cookies.
- Redirect URIs: `https://padel.example.com/api/auth/callback/<provider>`. `BETTER_AUTH_URL` sets the public base URL so the app works behind the proxy.
- Account linking: if a new login has the same **verified** email as an existing user, link it to that user.
- First login creates a player profile: display name (from the provider, editable), unique handle (slug), optional avatar from the provider.
- Admin: users whose email is in `ADMIN_EMAILS` get role `admin` (can resolve disputes, merge guest players, delete abusive content). Checked at request time, not stored, so changing the env var takes effect on restart.
- Development and tests: a name-only test login, on with `pnpm dev` or `ENABLE_DEV_LOGIN=1`. Never enabled in production.

## 4. Players and guest players

A match needs four players but not every friend will have an account yet. Support **guest players** (rules confirmed by Jorgen on 2026-12-09):

- When entering a match, pick existing players by name/handle, or type a new name to create a guest player. The guest belongs to the player who created it.
- **Guest history:** the creator's guests are listed under "My guests" in the player picker (and on `/guests`), so the same guest is quick to pick again. Other people do not see someone else's guests, except in matches the guest played in.
- **Linking to an account:** when the guest later signs up, the player who created the guest links it to that account from `/guests` (search registered players, pick one). The account owner gets a link request on their home page and must **accept** it; only then the guest is merged: every match, revision and stat of the guest moves to the account, and the guest disappears from guest lists. The owner can also decline, and the creator can cancel a pending request.
- A link is refused when the guest and the account played in the same match (one person can't be on court twice); fix that match first.
- **Merging guests:** when the creator added the same person twice, they merge one of their guests into another of their own guests from `/guests` ("Merge with another guest", then pick the guest to keep). No acceptance is needed because the creator owns both. It moves everything like a link does (matches, revisions, group memberships, ratings are replayed) and the merged guest's profile redirects to the kept guest. Refused when the two guests played in the same match, or when the guest being merged away has a pending link request (cancel it first). Decided by Jorgen on 2026-12-13.
- Guests cannot vote. Majority is computed over registered participants (section 7).
- Guest names are visible in matches, in groups they belong to, and in the global ranking (marked "guest", without a profile link for others; decided by Jorgen on 2026-12-09). A guest's profile page stays visible only to its creator.

## 5. Data model (Postgres, Drizzle)

Better Auth owns `user`, `session`, `account`, `verification`. App tables (UUID primary keys, `created_at`/`updated_at` timestamps everywhere):

```
player
  id, user_id (nullable, unique; null = guest), display_name, handle (unique),
  avatar_url, created_by_player_id (for guests), claimed_at, merged_into_player_id, locale,
  hide_from_rankings (bool), deleted_at (account deleted; row kept for history)

guest_link_request
  id, guest_player_id, target_player_id, requested_by_player_id,
  status ('pending'|'accepted'|'declined'|'cancelled'), created_at, resolved_at
  (at most one pending request per guest)

grp  ("group" is reserved)
  id, name, slug (unique), created_by, is_private (default true)
group_member
  group_id, player_id, role ('owner'|'admin'|'member'), joined_at   PK(group_id, player_id)
group_invite
  id, group_id, token (random, unique), created_by, expires_at, max_uses, uses

match
  id, played_on (date), played_at (optional time), location (text, optional), ended_early,
  group_id (nullable), format ('best_of_3'|'best_of_3_super_tb'|'one_set'|'best_of_5'),
  status ('pending'|'confirmed'|'disputed'|'void'),
  current_revision_id, created_by_player_id, confirmed_at
match_player
  match_id, player_id, team (1|2), slot (1|2)   PK(match_id, player_id)
  unique(match_id, team, slot)
match_revision            -- every proposed version of the result
  id, match_id, revision_no, proposed_by_player_id, created_at,
  deadline_at (created_at + 24h), note, ended_early, superseded_at
  players snapshot (jsonb: who is on which team) so edits can fix player mistakes
match_set
  revision_id, set_no, team1_games, team2_games,
  tiebreak_team1_points, tiebreak_team2_points (nullable),
  is_super_tiebreak (bool)
match_vote
  revision_id, player_id, vote ('approve'|'object'), comment, created_at
  PK(revision_id, player_id)
```

Notes:
- `match_player` always mirrors the current revision's player snapshot.
- A "duo" is not stored: it is the unordered pair `(least(p1,p2), greatest(p1,p2))` of the two players on the same team. Compute duo stats in SQL views.
- Indexes: `match_player(player_id)`, `match(status, played_on)`, `match(group_id)`, `match_revision(match_id)`.

## 6. Scoring rules and validation (`/src/domain/scoring.ts`)

Based on the FIP Rules of Padel (padelfip.com). Only game scores per set are recorded, not points, so deuce variants (advantage, golden point, star point) do not matter for the data.

Set validation (normal set):
- A set is won by the first team to 6 games with a 2-game lead: 6-0 … 6-4.
- At 5-5 play continues: 7-5 is valid.
- At 6-6 a tiebreak decides the set: recorded as 7-6, with optional tiebreak points (first to 7, win by 2, e.g. 7-5, 10-8).
- Anything else is invalid (6-5, 8-6, 7-3, 5-3 …) unless the match is marked unfinished (below).

Match formats:
- `best_of_3` (default): first to 2 sets; a third set is played only at 1-1.
- `best_of_3_super_tb`: as above, but the deciding set is a super tiebreak to 10 points, win by 2 (stored as points, counts as one set and, for game totals, as 1-0 games for the winner).
- `one_set`, `best_of_5`: same set rules.
- `free`: any number of sets (1 to 9) with any game score, so long sets like 12-10 are fine. Each set needs a winner (more games); tiebreak points are optional for a set of 7+ games won by one game. The team with the most sets wins, then the team with the most games, else a draw. With "ended early" the last set may be level. Added on 2026-12-09 at Jorgen's request (casual matches without fixed sets).
- No sets may be entered after the match is decided.

Unfinished matches: casual matches often stop when court time runs out. Allow an "ended early (time)" checkbox; then the last set may be incomplete (any game score) and the match winner is the team with more sets, then more games; equal is a draw. Unfinished matches count for game and set totals and as a draw or win in match totals. Show them with a small "time" badge.

Return a typed result: `{ valid, errors[], winner: 1|2|null, setsWon: [n,n], gamesWon: [n,n] }`. Unit-test every rule above, including edge cases.

## 7. Confirmation flow (`/src/domain/confirmation.ts`)

Rules (from Jorgen): any participant enters the result; the others approve or propose an edit; a majority must agree; with no objection it auto-approves after 24 hours.

Definitions: *voters* = registered players in the match (guests excluded). *Majority* = more than half of the voters (with 4 registered players: 3). The proposer of a revision automatically counts as an approve vote.

State machine per match (always about the current revision):

1. **Created** → revision 1, status `pending`, `deadline_at = now + 24h`. Notify the other voters in-app.
2. **Approve** vote → if approvals reach the majority: status `confirmed`, `confirmed_at = now`.
3. **Object** vote (with optional comment) → status stays `pending` but the auto-approve is blocked for this revision.
4. **Propose edit** → creates a new revision (new scores and/or players), supersedes the old one, resets votes, the proposer approves it, new 24h deadline. Each revision is kept for history.
5. **Deadline passes**:
   - no objections on the current revision → `confirmed` (auto-approve);
   - one or more objections and no majority → `disputed`.
6. **Disputed** matches stay out of stats. Any participant can propose a new revision (back to step 4); the creator or an admin can void the match.
7. **Single voter** (only the creator is registered): auto-confirms after 24h since nobody can object.
8. A confirmed match can be reopened only by proposing an edit; it then leaves the stats until confirmed again.

Votes can be changed until the match is settled, and votes are also accepted on a disputed match (a later majority confirms it). The creator may void a pending or disputed match; an admin may void any match. An edit may keep guests that are already in the match, even guests created by someone else.

Auto-approve is done by a sweeper started from Next.js `instrumentation.ts` (every 5 minutes, idempotent `UPDATE … WHERE status='pending' AND deadline_at < now()`), plus a lazy check whenever a match is read. With more than one app replica use a Postgres advisory lock; v1 runs one replica.

Only `confirmed` matches count in stats and rankings. Pending matches show in the player's own history with a "waiting for confirmation" label.

## 8. Statistics and rankings (`/src/domain/stats.ts` + SQL views)

For each confirmed match, each team scores: match result (W/L/draw), sets won/lost, games won/lost (including tiebreak sets as 7-6; super tiebreak as 1-0).

- **Duo stats** (per unordered pair): matches played, wins, losses, draws, win %, sets won/lost, games won/lost, game difference, last played.
- **Individual stats** = sum of the duo stats of every duo the player was in. This is exactly "the sum of all the scoring which happens in the duo". Also per player: best partner (highest win % with at least 3 matches), toughest opponents, current streak, form (last 5).
- **Rankings** (global, and per group using only matches tagged with that group):
  - Players and duos tables, sortable by games won (default, as in the old app's "Gewonnen games"), match wins, win %, game difference.
  - Period filter: all time, this year, last 30 days.
  - Win % ranking requires a minimum number of matches (default 5) to appear.
  - Ties share a position, as in the old app.
- Implementation (M4): each revision stores its evaluated result (`winner`, `team1_sets`/`team2_sets`, `team1_games`/`team2_games`). One SQL view, `team_result`, gives one row per team per confirmed match (current revision only). `src/lib/stats.ts` loads those rows with the period/group/player filter and aggregates them with the pure functions in `src/domain/stats.ts` (duo totals, player totals as the sum of duos, ranking, partners, opponents, form, streak). The scale (hundreds to thousands of matches) needs no caching or extra views. An integration test (`pnpm test:integration`, Postgres in CI) checks the view against the domain.
- Who appears: the global ranking lists non-deleted players, registered players and guests alike, who did not hide themselves, and duos of two such players; guests are marked "guest". Profiles: deleted players are not shown; a guest's page is visible only to the player who added it; a linked guest redirects to the account's profile.
- MMR is a separate rating next to these stats, see section 8a.

## 8a. MMR rating (added 2026-12-09, decided with Jorgen)

Every player gets an MMR (matchmaking rating) in the spirit of Dota 2, based on Elo. Decisions from the interview:

| Topic | Decision |
|---|---|
| Start | Everyone starts at **1000**. |
| Calibration | The first **10** confirmed matches of a player move their MMR about **twice** as much, so new players find their level quickly. |
| 2v2 | Personal win or loss: both partners win or both lose. Each side's strength is the **average MMR of its two players**, so a much stronger partner means a smaller gain for a win (and a smaller loss for a defeat), and a weaker partner the opposite. |
| Margin | **Bigger wins count more**: the change is scaled by the game difference. |
| Scope | **One global MMR** per player. Group leaderboards can sort by it; there is no per-group MMR. |

Formula (`/src/domain/mmr.ts`, pure and fully unit-tested):

- Team rating `R_A = (r_a1 + r_a2) / 2`, `R_B` likewise.
- Expected score `E_A = 1 / (1 + 10^((R_B − R_A) / 400))`, `E_B = 1 − E_A`.
- Actual score `S = 1` win, `0` loss, `0.5` draw (an "ended early" match with level sets and games).
- Margin multiplier `M = min(1.5, 0.75 + 1.5 × |games_A − games_B| / (games_A + games_B))`, using the match's games won (super tiebreak = 1-0). Examples: 7-6 7-6 → 0.87, 6-4 6-4 → 1.05, 6-3 6-4 → 1.14, 6-1 6-0 → 1.5. Draws use `M = 1`.
- Per player `K = 32`, or `K = 64` while the player has fewer than 10 rated matches.
- Change `Δ = round(K × M × (S − E))` for each player of the team. Partners get the same change except during calibration.

Rules:
- Only `confirmed` matches are rated. Guests have an MMR too (so their opponents' expectations are right). After a guest is linked to an account, the replay rates those matches for the account. Guests are shown in rankings, marked "guest".
- Matches are rated in play order (`played_on`, `played_at`, `confirmed_at`). Because results can be confirmed late, edited after confirmation, voided, or entered for an earlier date, the ratings are **recomputed by replaying all confirmed matches** whenever a match is confirmed, reopened or voided. At this scale (thousands of matches) that takes milliseconds.
- Storage: `rating_event(match_id, player_id, seq, mmr_before, mmr_after, delta, calibrating)` rebuilt by the replay (`src/lib/mmr.ts`, serialised with an advisory lock; also run once at startup), and `player.mmr` + `player.rated_matches` as the current values.
- UI: MMR on the player page with a small history chart, a "calibrating 3/10" label during calibration, the MMR change per player on the match page (+18 / −18), and MMR as a sort option in the rankings.

## 9. Groups

- Any user can create a group (name, slug). Creator is owner.
- Invite by link (`/groups/join/<token>`, optional expiry and max uses). Owners/admins can remove members and make admins.
- When entering a match, optionally pick a group; then players are suggested from that group first. A group match must have all participants in the group (guests are added to it automatically).
- A match entered without a group (or in the wrong one) can be moved into a group, to another group, or out of its group later from the match page ("Change group", `PUT /api/matches/:id/group`). Any registered participant may do this unless the match is void; the same membership rule applies (registered players must be members, guests are added). It changes only which group leaderboard the match counts in: no new revision, votes and confirmation status stay, and MMR is unaffected because it is global.
- Group page: leaderboard (players and duos), recent matches, members.
- The global ranking includes every confirmed match regardless of group. A user setting "hide me from the global ranking" is provided for privacy.
- Implementation (M6): `src/domain/groups.ts` (roles, invites, group-match check) and `src/lib/groups.ts`. Groups are private: only members see the group page, its leaderboard and `/api/groups/:slug`. Roles: the owner changes roles; owners and admins create and revoke invite links and remove members (admins only plain members); anyone can leave, except the last owner. The group leaderboard lists all members, guests included (hidden-from-ranking does not apply inside a group) and uses only matches tagged with the group (win % from 3 matches). In the match form the group's members are suggested first, and any member may pick a guest who is a member. Edits of a group match follow the same membership rule. When a guest is linked to an account, the guest's memberships move to the account.

## 10. Pages and UX

Mobile first, same look as the original: teal theme colour `#1f6f63`, Barlow Condensed headings, card rows with rank number, leader highlight, light/dark following the device. Bottom navigation on mobile: Home, Add match, Matches, Rankings, Profile (your own player page); a badge on Home for pending confirmations.

| Route | Purpose |
|---|---|
| `/` | Signed out: short intro and sign-in buttons. Signed in: "To confirm" list, my recent matches, my quick stats, top 5 of my main group. |
| `/privacy` | Public privacy policy (what is stored, what others see, cookies, where the data lives, deleting your account); contact email from `CONTACT_EMAIL`. Linked from /login; required for the Google consent screen. |
| `/login` | Provider buttons. |
| `/matches/new` | Step 1: date, optional group, format. Step 2: pick 4 players into Team A / Team B (search, recent partners first, add guest). Step 3: set scores with +/- steppers per set, live validation, tiebreak points field appears at 6-6, "ended early" checkbox. Submit. Allow "save and add another" for evenings with several matches (keeps date, group and players). |
| `/matches` | My matches, filter by status. |
| `/matches/[id]` | Result, teams, status and deadline countdown, votes, revision history, Approve / Object / Propose edit buttons for participants. |
| `/rankings` | Global players and duos tables with sort and period filters. |
| `/players/[handle]` | Profile, stats, partners table, opponents, match history. |
| `/duos/[handleA]/[handleB]` | Duo stats and shared matches. |
| `/groups`, `/groups/new`, `/groups/[slug]`, `/groups/join/[token]` | Group list, create, detail with leaderboard, join. |
| `/guests` | My guests: matches played, link a guest to an account, merge two guests, pending link requests. |
| `/settings` | Display name, handle, language, hide from global ranking, linked logins, delete account. |
| `/admin` | Disputed matches, users, guest merges (admins only). |

Empty states, loading skeletons, and accessible labels as in the original app (`aria-live` on scores, labelled buttons).

## 11. API

UI uses server actions; the same operations are exposed as JSON route handlers for a future mobile app or scripts. All require a session except health.

```
GET  /api/health                         → 200 {ok, db}
GET  /api/me
GET  /api/players?q=                     search
POST /api/players/guests                 {displayName}
GET  /api/players/:handle/stats?period=&groupId=
GET  /api/matches?status=&groupId=&playerId=
POST /api/matches                        {playedOn, playedAt?, location?, groupId?, format, endedEarly, teams:[[p,p],[p,p]], sets:[{team1, team2, tiebreak?, superTiebreak?}]}
GET  /api/matches/:id
POST /api/matches/:id/votes              {vote:'approve'|'object', comment?}
POST /api/matches/:id/revisions          {teams?, sets, note?}
POST /api/matches/:id/void               (creator/admin)
GET  /api/rankings?type=players|duos&sort=&period=&group=<slug>
GET  /api/guests                         my guests with match counts
POST /api/guests/:id/link                {targetPlayerId}   creates a link request
POST /api/guests/:id/merge               {intoGuestId}      merges my guest :id into another guest of mine
POST /api/link-requests/:id              {action:'accept'|'decline'|'cancel'}
GET|POST /api/groups, GET /api/groups/:slug, POST /api/groups/:slug/invites, POST /api/groups/join/:token
```

Authorization rules live in one module (`/src/lib/authz.ts`): only participants vote or propose edits; only group members see private group data; only admins see `/admin`. Validate every body with Zod, return `{error: {code, message}}` on failure. Basic rate limiting on writes (per user, in memory is fine for one replica).

## 12. Container and deployment

### Dockerfile
- Multi-stage: `deps` (pnpm install), `build` (`next build`, `output: "standalone"`), `runtime` on `node:22-alpine`.
- Runs as non-root user, `EXPOSE 3000`, `HEALTHCHECK` on `/api/health`.
- Entrypoint runs Drizzle migrations, then `node server.js`.
- Build multi-arch (`linux/amd64`, `linux/arm64`) so it runs on any server.

### docker-compose.yml (production example)
```yaml
services:
  app:
    image: ghcr.io/jorgentol/padel:latest
    env_file: .env
    depends_on: { db: { condition: service_healthy } }
    ports: ["127.0.0.1:3000:3000"]   # or join the proxy's network instead
    restart: unless-stopped
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_DB: padel, POSTGRES_USER: padel, POSTGRES_PASSWORD: ${POSTGRES_PASSWORD} }
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U padel"], interval: 10s }
    restart: unless-stopped
  backup:
    image: prodrigestivill/postgres-backup-local
    # daily pg_dump to ./backups, keep 7 daily / 4 weekly
volumes: { pgdata: {} }
```
`docker-compose.dev.yml` runs only Postgres for local development.

### Environment (`.env.example`)
```
DATABASE_URL=postgres://padel:...@db:5432/padel
BETTER_AUTH_SECRET=            # openssl rand -base64 32
BETTER_AUTH_URL=https://padel.example.com
ADMIN_EMAILS=
GOOGLE_CLIENT_ID= / GOOGLE_CLIENT_SECRET=
MICROSOFT_CLIENT_ID= / MICROSOFT_CLIENT_SECRET=
APPLE_CLIENT_ID= / APPLE_CLIENT_SECRET=          (optional)
OIDC_ISSUER= / OIDC_CLIENT_ID= / OIDC_CLIENT_SECRET= / OIDC_NAME=   (optional)
AUTO_APPROVE_HOURS=24
```

### Production server
- DNS: `A`/`AAAA` record (or CNAME / Cloudflare Tunnel) for `padel.example.com` pointing at the server.
- TLS and routing by whatever reverse proxy already runs on the server. Provide examples in the README for Caddy (`padel.example.com { reverse_proxy app:3000 }`), Traefik labels, and Nginx Proxy Manager.
- Register the OAuth apps in Google Cloud Console and Microsoft Entra with the redirect URIs from section 3.
- CI: GitHub Actions builds, tests and pushes the image to GHCR on every push to `main` and on tags. Updating on the server = `docker compose pull && docker compose up -d` (optionally Watchtower).

## 13. Security and privacy
- Secrets only from env; never commit `.env`.
- Better Auth handles CSRF, state/PKCE and secure cookies; set `trustedOrigins` to the public URL.
- Security headers (CSP, HSTS via proxy, frame-ancestors none).
- Only display names and handles are public; emails never shown.
- Account deletion: deletes login data and turns the player into an anonymous guest ("Deleted player") so other people's match history stays intact.

## 14. Testing
- Unit (Vitest): every rule in `scoring.ts`, every transition in `confirmation.ts` (including time travel past the deadline, objections, edits, single voter, guests), stats aggregation with rotating partners.
- Integration: Postgres via Testcontainers or the dev compose; SQL views match the domain stats.
- E2E (Playwright): sign in with a test OIDC provider or a dev-only credentials login enabled by `NODE_ENV=development`, add a match, confirm from another user, see rankings update.

## 15. Milestones (each ends in a working, deployable state)

1. **M0 Scaffold:** Next.js + TypeScript + Drizzle + Postgres, CSS ported from the original app, i18n setup, Dockerfile, compose, CI building the image, `/api/health`, `CLAUDE.md` with commands and conventions.
2. **M1 Auth and profiles:** Better Auth with Google and Microsoft (+ generic OIDC), player profile on first login, settings page.
3. **M2 Matches:** scoring domain + tests, new-match flow with guests, match list and detail (no confirmation yet; matches stay pending).
4. **M3 Confirmation:** votes, objections, revisions, 24h sweeper, "To confirm" inbox and badge.
   **M3b Guest linking:** "My guests" in the picker and on `/guests`, link requests that the account owner accepts, merge of the guest's matches (section 4).
5. **M4 Stats and rankings:** SQL views, rankings page, player and duo pages, period filters.
6. **M5 MMR:** rating domain + tests, replay on confirm/reopen/void, rating history, MMR on player and match pages, MMR sort in rankings (section 8a).
7. **M6 Groups:** groups, invites, group leaderboards, group-scoped match entry.
8. **M7 Polish and launch:** PWA manifest and icons, empty states, admin page (`/admin`: counts, disputed matches, users, guest links; voiding happens on the match page), home page with quick stats and the top 5 of your first group, backups, README deploy guide, go live on the production server.

## 16. Open questions (sensible defaults chosen; change if wanted)
- Default ranking sort: games won (like the old app) vs match wins. Default: games won.
- Apple login: only if Jorgen has an Apple Developer account. Default: off.
- Majority with guests: counted over registered players only. Default as described.
- MMR as the default ranking sort instead of games won: default stays games won; MMR is a sort option.
- Notifications beyond in-app (email or push): later.
