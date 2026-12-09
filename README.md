# Padel

A multi-user website for recording padel matches, confirming results with the other players, and tracking statistics per duo and per player.

It grows out of a one-page padel game counter and turns it into a real app: sign in with Google, Microsoft or another OpenID Connect account, enter match results after play, let the other players approve them, and see global and group rankings.

## Status

Planning done, implementation starting. The full specification is in [docs/design.md](docs/design.md), and the work follows its milestones (section 15), one pull request per milestone.

## Stack

TypeScript, Next.js (App Router), Better Auth, Postgres, Drizzle, shipped as a portable Docker image with a Postgres container.

## Deployment

Production runs at https://padel.jorgentol.com. Deployment steps will be added to this README in milestone M6.
