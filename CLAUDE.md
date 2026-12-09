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

Not set up yet. Milestone M0 adds the dev, test, lint, build and Docker commands here.
