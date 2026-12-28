# CLAUDE.md

Journal -- a personal journaling app, single user per instance (friends can run their own). Each day holds a diary page, photos, voice recordings and answers to question prompts, next to todos, habits, a bucket list, lessons learned and notes. Architecture, data model, roadmap: [PLAN.md](./PLAN.md).

## Stack

- Yarn 4 workspaces, node-modules linker. Packages export TS source directly: only the client is built
- `packages/common` -- crypto contract (browser-safe) + env settings (Node-only, `./node`), no internal deps
- `packages/db` -- piqued query layer over Postgres 17 (Docker): `packages/db/CLAUDE.md`. Never hand-edit the live DB, change it with a migration
- `packages/ui-common` -- shared Vue components
- `packages/server` -- Hono RPC backend: `packages/server/CLAUDE.md`
- `packages/client` -- Vite + Vue client: `packages/client/CLAUDE.md`
- `packages/android` -- the Android app, a Capacitor shell around the client: `packages/android/CLAUDE.md`
- `packages/design` -- the sources of the roses and the app icon: `packages/design/README.md`. Not a workspace, and nothing loads it: the app reads copies
- TypeScript 6 everywhere (vue-tsc issues: rollback path in README)

## Commands

`yarn dev`, `yarn typecheck`, `yarn test`, `yarn lint`/`lint:fix`, `yarn format`/`format:check`, `yarn db:up`/`db:down`, `yarn build`

`yarn check` runs format + lint + typecheck + test + build in sequence. Use it after a change instead of chaining the individual commands. `build` is the only step that actually invokes the Sass compiler, typecheck skips `<style>` blocks entirely.

## Conventions

- Git: Graphite (`gt`) stacked-PR workflow, `gt create` not raw `git checkout -b`
- Every workspace declares its own deps, no relying on hoisting

## Status (update as phases complete)

- Phases 1-4 done (scaffold, DB core, entries, prompts), plus tasks, bucket list, habits, week notes, lessons
- Built, awaiting the owner's hands-on check
  - Auth, E2E encryption, voice, hosting, PWA (PLAN.md roadmap)
  - The phone redesign and its second round: on the owner's phone and live journal since 2026-12-25
  - The phone's third round, every screen built from one shared kit of parts: on the owner's phone and live journal since 2026-12-26
  - Notes: a list of their own, with a screen for each
  - The calendar: a tab with day columns, Google's events beside the journal's own, and Past as its month view
- Data model, resolved decisions, rationale: PLAN.md
