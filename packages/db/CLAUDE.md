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
  - The CHECKs were added `NOT VALID`, which only skips rows that existed at migration time: tables start empty on a new instance, so every row is checked on write
  - A table created with its CHECK (`habit`) has a valid one from the start
  - So the server can't sort or search these columns
- Every `date`, `timestamp` and `timestamptz` column is a luxon `DateTime` in zone `utc`, on read and write
  - A `date` is a civil day: UTC midnight, `.toISODate()` gives the day back. The process timezone never matters
  - Columns: pg type parsers in `client.ts` (OIDs 1082, 1114, 1184)
  - Dates inside a composite value: piqued's own `parse()`, which `.yarn/patches` changes to return a `DateTime` for its `Date` spec tag
  - A column that is an array of dates: no table has one, and pg would return plain `Date`s. The first one needs its own parser in `client.ts`
  - A `DateTime` parameter: the same patch sends it as `toISO()`, which Postgres reads as a date, timestamp or timestamptz by the column it meets
  - `client.ts` sets luxon's `throwOnInvalid` and its type flag, so every `DateTime` is typed valid
  - Callers never use `Date`. Convert to the API's strings at the edge: `.toISODate()` for a day, `.toISO()` for an instant
- piqued's patch is in `.yarn/patches` (`@piqued/client`): re-apply with `yarn patch -u @piqued/client` when upgrading it
- `mood` is keyed by its day (`mood_date`), not by a row id, and hangs off no entry
- `week_note` is keyed the same way by its week's Monday (`week_start`); a CHECK refuses any other day
- `recording.transcript` is ciphertext with a valid CHECK from the start, NULL = not transcribed
- `habit.minimum` is the smallest version that still counts, NULL = none. A completion doesn't record which version was done
- `prompt_response.prompt_group_id` is the question group the row came from, NULL = typed onto the entry, older than the column, or its group was deleted
- Deleting a parent row cascades to its children (prompts, tag links, bucket list and habit completions, recordings, prompt responses): callers don't delete children first
  - Except a deleted question group: its prompts go, the answers stay with a NULL group
- An applied migration is history: never edit one, add a new one
- Codegen reads the URI in the root `piqued.toml`, which is hard-coded to the local `journal` database
  - `DB_NAME` doesn't affect it
  - To generate from a scratch database, point it there temporarily, then put it back

## Flow

1. `yarn db:up` starts Postgres in Docker
2. `yarn db:new <name>` creates a migration, then write both its SQL files
3. `yarn db:upgrade` applies pending migrations (`DB_NAME` picks the database)
4. `yarn db:codegen` runs `piqued --config piqued.toml`, then retypes the `Date` row types in `postgres.ts` as `DateTime`. Run it after step 3
   - The runtime `spec` keeps piqued's `Date` tag on purpose
   - The script fails if piqued's output format changes
5. Commit the generated files: Prettier and ESLint skip them

`yarn setup` runs steps 1 and 3 on a fresh machine: generated files are committed, so it runs no codegen.

## Dependencies

- `@journal/common` -- `settings` (DB host, port, credentials) via the Node-only entry

## Integration

- `packages/server` -- every query goes through `smartClient()` and the table builders
- Root scripts -- `db:upgrade` calls `upgrade` and `closePool`
