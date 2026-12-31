# packages/server -- Hono on Node

Typed RPC backend. Exports `AppType` from `src/app.ts`, consumed by the client's `hc<AppType>`.

## Layout

- `src/app.ts` -- composes every router into one chained instance (AppType is inferred from that chain), plus the error handler and the body limit
- `src/index.ts` -- the process entry: wraps `app`, adds the JSON 404, serves the built client in production
- `src/routers/<domain>.ts` -- that domain's routes, one chained `Hono` per file
- `src/db/<domain>.ts` -- that domain's data access and zod body schemas, one file per table family
- `src/errors.ts` -- the typed errors db functions throw, and the one handler that turns every error into a response
- `src/validators.ts` -- shared param/date schemas and the `validate` wrapper every route uses
- `src/body-limit.ts` -- request size limits
- `src/session.ts` -- the signed session cookie and the `requireSession` middleware
- `src/storage.ts` -- recording and photo files on disk, by server-made key
- `src/ciphertext.ts` -- the schema every free-text field must pass

## Rules

- Public vs session-guarded: a router registered above `.use(requireSession)` in `app.ts` is public (health, `/api/auth/*`); everything below needs a session
  - `GET /auth/status` renews a signed-in session, so its days count from the last open
- PATCH vs PUT
  - A row with an id: PATCH, partial: a field left out stays, null clears one that can be empty
    - A recording's one change is its `transcript`
    - A task's `timing` (time, length, how long before it rings) is one field, so half can't be sent. Clearing the task's day clears it
    - Except a note and an event: PUT `/notes/:id` and `/events/:id` send all of it, and create or replace under the client's own id
      - A note sent with `blank: true` and no recording stored is deleted, or not made. Only the client can tell its text is blank
  - What a day or a week names: PUT, creates or replaces, repeatable
    - A habit's day: PUT `/habits/:id/completions/:date` marks it, DELETE unmarks it
    - A day's mood: PUT `/moods/:date`, DELETE clears it
    - A week's note: PUT `/weeks/:start_date/note`; no DELETE, an emptied note is an encrypted empty string
  - Which notifications hold a habit: PUT `/habits/:id/notifications`, sets exactly those sent
- A week keeps which habits it asked for and how often, so a later change to a habit leaves past weeks alone
  - PUT `/weeks/:start_date` opens the current week: it gets every active habit, and so does each week missed since the last one with habits
  - Adding a habit, or changing how often it's asked for or whether it's active, sends the current `week_start` and changes that week too
    - A stopped habit stays in that week once its number is reached
  - Both take only the week around the server's today, a day either way for the timezone
  - Setting a note can create a week, but gives it no habits
- Ticking a repeating task makes the next one, in the same transaction
  - Unticking deletes that one if it's still open
- Safe to send twice, for a client whose first reply got lost
  - A tick of a repeating task makes one next task, however often it's sent
  - A task, habit, notification, lesson, bucket-list item, question group or prompt can be created with the client's own id: a repeat replaces the fields a create takes and returns that row
    - A repeated prompt changes only its text. A repeated notification keeps its `number`
  - A note or event saved again keeps one row. One deleted meanwhile is stored again, so what was typed isn't lost
    - An event keeps its `number`, but one stored again after a delete gets a new one
  - An entry for a day that has one returns that entry
  - A question group the entry already has returns its stored rows
  - A bucket-list completion is once per item and day
  - A recording upload carries the client's own id and recording time: a repeat returns the stored row, the same id for another entry, prompt or note is a 409
    - One for a note that isn't there makes the note
    - So does a photo upload, with the time it was picked: the same id for another entry is a 409
- Errors and validation
  - Every error body is `{ error: string }`
  - A db function reports a missing row or a clash by throwing `NotFound` / `Conflict`; a route never branches on it
    - A write the stored row can't take, like a `timing` for a task with no day: `BadRequest`, a 400
  - `handleError` also maps Postgres errors: foreign key (23503) to 404, unique (23505) to 409, malformed value (22P02, 22007, 22008) to 400; anything else is a logged 500
  - Every route that takes input validates through `validate(...)`, so a failure is a 400 `{ error }`
    - Every id in a path must be a UUID, every day uses `calendarDate`, a week's Sunday `weekStartDate`
- Deletes are idempotent: a missing id is still 204
- The client calls every route but four: PUT and DELETE `/moods/:date`, DELETE `/entries/:id`, DELETE `/prompt-responses/:id`
- Dates cross the wire as strings (`.toISODate()` for a day, `.toISO()` for an instant) and become `DateTime` right after validation
- In production a missing file under `/models/` or `/assets/` is a 404, never `index.html`: the client would cache the page as that file
- A recording's or photo's file is written before its row, and removed after it
  - A failed removal is logged, never a failed request. It leaves an orphan ciphertext file, and so does a crash between the two steps
- A photo's image is the one response with a cache header: the browser can keep it for a year, since its bytes never change under its id

## Flow

1. `index.ts` builds `app`, adds the JSON 404 and, in production, the static client
2. `limitBody` caps every request at 1 MB, except a recording or photo upload, capped at 50 MB. A request has 20 minutes to arrive, for an upload on a slow line
3. A router above `requireSession` answers, or `requireSession` rejects with 401
4. A route validates its param and body, then calls one `src/db` function
5. The db function queries through `@journal/db` and throws a typed error when the row is missing or taken
6. `handleError` turns any thrown error into the response

## Dependencies

- `@journal/common` -- the ciphertext check, key-length constants, `settings`
- `@journal/db` -- every query, through `smartClient()` and the table builders

## Integration

- `packages/client` -- imports `AppType` for its typed RPC calls, nothing else
