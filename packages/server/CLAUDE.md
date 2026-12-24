# packages/server — Hono on Node

Typed RPC backend. Exports `AppType` from `src/app.ts`, consumed by the client's `hc<AppType>`.

## Layout

- `src/app.ts` — composes every router into one chained instance (AppType is inferred from that chain), plus the error handler and the body limit
- `src/index.ts` — the process entry: wraps `app`, adds the JSON 404, serves the built client in production
- `src/routers/<domain>.ts` — that domain's routes, one chained `Hono` per file
- `src/db/<domain>.ts` — that domain's data access and zod body schemas, one file per table family
- `src/errors.ts` — the typed errors db functions throw, and the one handler that turns every error into a response
- `src/validators.ts` — shared param/date schemas and the `validate` wrapper every route uses
- `src/body-limit.ts` — request size limits
- `src/session.ts` — the signed session cookie and the `requireSession` middleware
- `src/storage.ts` — recording files on disk, by server-made key
- `src/ciphertext.ts` — the schema every free-text field must pass

## Rules

- Public vs session-guarded: a router registered above `.use(requireSession)` in `app.ts` is public (health, `/api/auth/*`); everything below needs a session
- PUT vs PATCH
  - Entries: PUT, full replace, every field required
  - Everything else: PATCH, partial, a field left out stays
  - A bucket-list item's `tag_ids` is the one list field: it replaces the whole set
  - A habit's `minimum`: PATCH with null clears it
  - A habit's day: PUT `/habits/:id/completions/:date` marks it, DELETE unmarks it, both repeatable
  - A day's mood: PUT `/moods/:date` creates or replaces it, DELETE clears it, both repeatable
  - A week's note: PUT `/week-notes/:week_start` creates or replaces it; no DELETE, an emptied note is an encrypted empty string
- Errors and validation
  - Every error body is `{ error: string }`
  - A db function reports a missing row or a clash by throwing `NotFound` / `Conflict`; a route never branches on it
  - `handleError` also maps Postgres errors: foreign key (23503) to 404, unique (23505) to 409, malformed value (22P02, 22007, 22008) to 400; anything else is a logged 500
  - Every route that takes input validates through `validate(...)`, so a failure is a 400 `{ error }`; every `:id` uses `idParamSchema`, every day uses `calendarDate`, a week's Monday `weekStartDate`
- Deletes are idempotent: a missing id is still 204
- Dates cross the wire as strings (`.toISODate()` for a day, `.toISO()` for an instant) and become `DateTime` right after validation
- A recording's one change is its `transcript`: PATCH `/recordings/:id`, null removes it
- In production a missing file under `/models/` or `/assets/` is a 404, never `index.html`: the client would cache the page as that file
- Recording files are removed after the database delete, best effort: a failure leaves an orphan ciphertext file, never a failed request

## Flow

1. `index.ts` builds `app`, adds the JSON 404 and, in production, the static client
2. `limitBody` caps every request at 1 MB, except a recording upload, which has its own 50 MB cap
3. A router above `requireSession` answers, or `requireSession` rejects with 401
4. A route validates its param and body, then calls one `src/db` function
5. The db function queries through `@journal/db` and throws a typed error when the row is missing or taken
6. `handleError` turns any thrown error into the response

## Dependencies

- `@journal/common` — the ciphertext check, key-length constants, `settings`
- `@journal/db` — every query, through `smartClient()` and the table builders

## Integration

- `packages/client` — imports `AppType` for its typed RPC calls, nothing else
