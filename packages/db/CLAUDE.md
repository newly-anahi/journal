# packages/db -- piqued query layer

`@journal/db`: the Postgres connection, typed query builders, and schema migrations.

## Layout

- `src/client.ts` -- the pg pool, `smartClient()` (`using client = await smartClient();`), `upgrade()`, `closePool()`
- `src/postgres.ts`, `src/tables.ts` -- piqued-generated per-table types and `TableBuilder`s. Never hand-edit, regenerate with `yarn db:codegen`
- `src/index.ts` -- the package's public surface: the above plus the generated row types (`Entry.t`) and the query-builder primitives, so callers never import `@piqued/client`
- `upgrades/` -- migrations, a DAG: each `<name>#<hash>/` holds `upgrade.sql`, `downgrade.sql`, `migration.toml` (its parents)

## Facts to know

- Two things share the name "piqued"
  - The Rust `piqued` binary: codegen only, installed with its own curl script. Needed only after you add a migration, not for setup
  - `@piqued/client` (npm): the runtime and the `piqued-migrate` bins
- Free-text columns hold client-side ciphertext (`v1.<base64>`), never plaintext
  - A CHECK named `<table>_<column>_ciphertext` enforces it on every encrypted column
  - The first CHECKs were added `NOT VALID`, which only skips rows that existed at migration time: every row is still checked on write
  - A column created with its CHECK has a valid one from the start
  - So the server can't sort or search these columns
- Every `date`, `time`, `timestamp` and `timestamptz` column is a luxon `DateTime` in zone `utc`, on read and, except `time`, on write
  - A `date` is a civil day: UTC midnight, `.toISODate()` gives the day back. The process timezone never matters
  - Columns: pg type parsers in `client.ts` (OIDs 1082, 1083, 1114, 1182, 1184)
    - An array needs a parser of its own, or pg returns plain `Date`s. Only `date[]` has one, for `event.skipped_dates`
  - Dates inside a composite value: piqued's own `parse()`, which `.yarn/patches` changes to return a `DateTime` for its `Date` spec tag
  - A `DateTime` parameter: the same patch sends it as `toISO()`, which Postgres reads as a date, timestamp or timestamptz by the column it meets
    - Not as a `time`, which takes no ISO timestamp: write an `HH:MM` string with `cast(value, "time")`
    - Nor in a list, which goes out as quoted JSON: write `YYYY-MM-DD` strings with `cast(values, "date[]")`
  - `client.ts` sets luxon's `throwOnInvalid` and its type flag, so every `DateTime` is typed valid
  - Callers never use `Date`. Convert to the API's strings at the edge: `.toISODate()` for a day, `.toISO()` for an instant, `.toFormat("HH:mm")` for a `time`
- piqued's patch is in `.yarn/patches` (`@piqued/client`): re-apply with `yarn patch -u @piqued/client` when upgrading it
- `mood` is keyed by its day (`mood_date`), not by a row id, and hangs off no entry
- `week` is one week, unique by its Sunday (`start_date`): a CHECK refuses any other day
  - `habit_week` holds the habits that week asked for, each with its days a week. `habit.times_per_week` is only what each new week asks for
  - A week with no `habit_week` rows can be one that only has a note, or one from before the table: its habits were never stored
  - `habit.active` is false once the habit is stopped: new weeks don't ask for it, its history stays
- `event` is when one thing happens: once or repeating, timed or all day, always under its own name
  - A `notification` with `minutes` blocks time every week too, and the calendar draws it, but it's no `event`
  - A task's time is on `task`, set only with its `planned_date`. Not an `event` pointing at it: the day would be kept twice
- A stored weekday is an ISO number, Monday 1 to Sunday 7, though weeks start on Sunday
  - `prompt_group.days`: the weekdays a question set shows on, empty = only when asked for
- `recording` belongs to an entry or to a note, exactly one, by a CHECK
  - `transcript` NULL = not transcribed
- `habit.minimum` is the smallest version that still counts, NULL = none. A completion doesn't record which version was done
- `task.repeat_on` NULL on a repeating task = the next one is counted from the day it's done
- `prompt_response.prompt_group_id` is the question group the row came from, NULL = typed onto the entry, older than the column, or its group was deleted
- Deleting a parent row cascades to its children (prompts, a week's or notification's habit rows, bucket list and habit completions, recordings, photos, prompt responses): callers don't delete children first
  - A deleted habit takes its rows in weeks and notifications, never the notifications
  - Except recordings, an entry's or a note's, and photos: a cascade leaves their files on disk, so the server deletes these rows first to get the file names
  - Except a deleted question group: its prompts go, the answers stay with a NULL group
  - Except a deleted task: the one made from it by a tick stays, with a NULL `repeated_from`
- An applied migration is history: never edit one, add a new one
- The local `journal` database may hold someone's real journal: never write to it, migrations included
  - `yarn db:upgrade` without `DB_NAME` does just that
  - A new migration goes to a scratch database on the same Postgres, `journal_e2e` below. No script makes it
- Codegen reads the URI in the root `piqued.toml`, which names `journal`. `DB_NAME` doesn't affect it

## Flow

1. `yarn db:up` starts Postgres in Docker
2. `yarn db:new <name>` creates a migration, then write both its SQL files
3. `DB_NAME=journal_e2e yarn db:upgrade` applies pending migrations to the scratch database
   - Try the way down too: `DB_NAME=journal_e2e yarn db:upgrade --version '<parent>' -d`, the parent as `migration.toml` names it. Then up again
4. Point the `uri` in `piqued.toml` at `journal_e2e`, run `yarn db:codegen`, then put the `uri` back
   - It runs `piqued --config piqued.toml`, then retypes the `Date` row types in `postgres.ts` as `DateTime`
   - The runtime `spec` keeps piqued's `Date` tag on purpose
   - The script fails if piqued's output format changes
5. Commit the generated files: Prettier and ESLint skip them

`yarn setup` is for a fresh machine, where `journal` is still empty: it runs step 1, then applies every migration to `journal`. Generated files are committed, so it runs no codegen.

## Dependencies

- `@journal/common` -- `settings` (DB host, port, credentials) via the Node-only entry

## Integration

- `packages/server` -- every query goes through `smartClient()` and the table builders
- Root scripts -- `db:upgrade` calls `upgrade` and `closePool`
