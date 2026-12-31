# Journal -- Project Plan

A personal journaling app for one person (the owner): voice recordings, free-form entries, prompts, tasks, habits, a bucket list and lessons learned, organized by day, and notes outside the days.

- Single user
- Hosted on a VPS, reachable only over Tailscale
- End-to-end encrypted: the server never sees plaintext of any free-text column
- Used on the phone through the Android app or as a PWA
- Under the hood it is a date-organized notes app, one entry per day

## Stack

| Layer           | Choice                                                  | Notes                                                                                                             |
| --------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Package manager | Yarn 4                                                  | Pinned by `packageManager` and the `volta` field (Corepack only in the Docker image), `nodeLinker: node-modules`. |
| Frontend        | Vite + Vue 3 (Composition API) + TypeScript             | vue-router; Pinia only if state outgrows composables.                                                             |
| Server          | Hono on Node (`@hono/node-server`)                      | Typed RPC via `hono/client`, zero codegen. Validation with zod (`@hono/zod-validator`).                           |
| Database        | Postgres + piqued                                       | Typed SQL, own workspace (`packages/db`). Docker Compose.                                                         |
| Auth            | One user                                                | Passphrase-derived auth key + signed session cookie. See Key design.                                              |
| Files           | Client-encrypted audio and photos on the VPS filesystem | Behind a small `Storage` interface.                                                                               |
| Hosting         | VPS + Docker Compose + Tailscale serve                  | No public ports. `tailscale serve` gives HTTPS on the tailnet.                                                    |
| Phone           | Android app (Capacitor shell) or PWA                    | The shell loads the phone's screens from the server. See `packages/android`.                                      |

## Threat model

- What E2E stops
  - The VPS host
  - Anyone holding the database or its backups
  - Both see ciphertext only for every free-text column
- What still leaks (plaintext by design)
  - Dates, row ids, `done_date`, `planned_date`, `position`
  - Recording mime types and durations
  - How many photos a day has, when each was picked, and its size
  - Which days have entries, and how many prompts, tasks, items and lessons exist
  - How many notes there are, when each last changed, and which have voice notes
  - Which days are favorites
  - The weekdays each question set shows on, never which set
  - How often each habit is meant to happen and which days it was ticked, never which habit it is
  - Which habits each week asked for and how often, and which are stopped
  - Which habits have a minimum, never its text
  - Which day each task is planned for, never what the task is
  - Which tasks repeat, how often, their fixed dates, and which tick made which
  - Which days have a mood, never which mood: every mood ciphertext has the same length, so length says nothing
  - Which weeks have a note and about how long it is, never its text
  - Which voice notes have a transcript and about how long it is, never its text
  - Each notification's time, days, length, whether it rings or lists todos, and which habits it holds, never its name
  - Each event's days, repeat, skipped days, time, length and how long before it rings, never its name, description or location
  - Each todo's time of day, length and how long before it rings, never what it is
- Transcribing sends nothing out: the device runs the model, and the journal's own server serves the model and the engine
- Single user per instance
  - Friends run their own instance
- Passphrase strength is the only barrier against offline guessing
  - Applies to anyone holding the DB or a backup: each guess costs 600k PBKDF2 iterations
- Lost passphrase = data gone for good
  - The passphrase is the only way to unwrap the DEK
  - No recovery path
- No passphrase change
  - If it leaks, start a new journal and import from an export
- Not covered
  - A compromised phone or browser while unlocked
  - A malicious server that serves altered client code (the client JS comes from the same host)
  - Once the Android app is allowed to read the calendar, the app's pages, which the server sends, can read every event on the phone
    - The journal's own pages keep events in memory: never sent to the server, stored or exported
  - No login rate limit: Tailscale is the outer wall
  - A notification's name, and the todo and habit names it lists, are plaintext on the phone and show on its lock screen
    - The server gets a notification's name encrypted, and has the todo and habit names encrypted already
  - The home screen widgets' copy is plaintext in the Android app's private storage, out of backups
    - For today and the 13 days after: open todo and habit names, and the names of the journal's events, timed todos and notifications
    - No description, location or note, and none of the phone's calendar events: a widget reads those as it draws
  - The widgets show names on the home screen, a phone calendar's event titles too, with the journal closed
    - Never on the lock screen
    - Lock and a lost session the app sees remove the copy. One that expires with the app closed leaves it until then
  - The export file, a downloaded voice note and a downloaded photo are plaintext wherever they are saved
  - Logout clears the browser's cookie only: a copied cookie stays valid until expiry (rotate `SESSION_SECRET` to revoke)

## Key design

One passphrase does auth and encryption. The server only ever sees derived values.

1. Client: `PBKDF2-SHA256(passphrase, salt, 600k)` gives master bits (WebCrypto, no dep)
2. Client: HKDF splits the master bits into `authKey` (sent to the server) and `wrapKey` (never leaves the client)
3. Server: stores `scrypt(authKey)` (`node:crypto`), its `auth_hash_salt`, the PBKDF2 salt, and `wrapped_dek`
4. Client: `wrapKey` unwraps the DEK (random AES-256-GCM key), imports it as non-extractable, keeps it in IndexedDB

Ciphertext format

- `"v1." + base64(iv(12) || ciphertext+tag)`, stored in the existing `text` columns
  - No column type changes
  - Shape: `v1.` + standard base64 decoding to at least 28 bytes (12-byte IV + 16-byte tag)
  - A value without that shape is an error in the client (no plaintext fallback)
  - Every encrypted column has a `CHECK (... ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$')`, so the database refuses plaintext too
- No AAD
  - One DEK for everything
  - `createPromptResponsesFromGroup` copies `prompt.text` into `prompt_response.prompt_text`
    - The copied ciphertext stays valid, so the server copies it unchanged
    - Binding ciphertext to a row would break that copy
- Audio: the whole blob is one AES-GCM message (`encryptBytes`)

Encrypted columns

- `entry.name`, `entry.body`
- `prompt_response.prompt_text`, `prompt_response.response`
- `prompt.text`
- `prompt_group.name`, `prompt_group.description`
- `task.text`, `task.description`, `task.location`, `task.checklist`
- `bucket_list_item.text`, `bucket_list_item.description`, `bucket_list_item.location`
- `lesson.text`
- `note.text`
- `habit.text`, `habit.minimum`
- `mood.value`
- `week.note`
- `recording.transcript`
- Recording audio bytes on disk
- Photo bytes on disk, beside the recordings

Plaintext columns

- All ids and `created_at`
- `note.updated_at`
- `entry.entry_date`, `task.done_date`, `task.planned_date`, `event.start_date`, `end_date`, `until_date`, `skipped_dates`, `bucket_list_completion.done_date`, `habit_completion.done_date`, `mood.mood_date`, `week.start_date`
- `entry.favorite`
- `task.repeat_every`, `repeat_unit`, `repeat_on`, `repeat_month_day`, `repeated_from`
- `task.number`, `time`, `minutes`, `notify_minutes`
- `event.number`, `time`, `minutes`, `notify_minutes`, `days`, `repeat_every`, `repeat_unit`
- `habit.times_per_week`, `habit.active`, `habit_week.times_per_week`
- `prompt.position`, `prompt_group.days`
- `recording.mime_type`, `duration_ms`, `path`, and whether it's an entry's or a note's
- `photo.path`

## Hosting

- One VPS, Docker Compose: `db` (no published port) and `app` (bound to 127.0.0.1), volumes `db-data` and `audio`
- Firewall allows only `tailscale0`, SSH included
- `tailscale serve` terminates HTTPS at `https://<host>.<tailnet>.ts.net`
  - HTTPS is required: `crypto.subtle`, `getUserMedia` and service workers need a secure context
- The server serves the built client (`serveStatic` + SPA fallback) in prod
  - A missing file under `/models/` or `/assets/` is a 404, never `index.html`
- The image build downloads the speech model (needs internet), in a layer of its own
- Deploy: `ssh`, `git pull`, `docker compose -f docker-compose.prod.yml up -d --build`
- Backups: nightly `pg_dump` to `backups/<month>/<timestamp>/` on the VPS
  - The stored files the dump names go to `backups/<month>/files/`, each copied once a month
  - Each backup's `files.txt` lists those it needs, so a restore says how many are missing
  - The newest 14 backups are kept, and a month goes whole with its last one
  - `scripts/backup.sh` then uploads what the bucket lacks to the `journal-offsite` rclone remote (README), a month's files before its dumps
    - Without the remote the run fails, with the local backup kept
  - Safe to store offsite: what was written or said is ciphertext
- First deploy restores a dump of the migrated local DB

### Laptop (now), VPS later

- Same prod stack on the owner's Mac, reached the same way: `tailscale serve --bg 3000` from the macOS Tailscale app
- `docker-compose.prod.yml` gets a top-level `name: journal-prod`
  - Both compose files live in the repo root, so without it the prod stack takes the dev project name and reuses the dev `db-data` volume (the real local journal)
  - Every command (up, backup.sh, restore.sh) then targets the prod project, on the laptop and on a VPS alike
- Docker Desktop starts at login; `restart: unless-stopped` brings the stack back
- Nightly backup: `scripts/com.journal.backup.plist` (launchd agent, 03:00, log in `backups/backup.log`); the README renders `__REPO__` into it with `sed`
  - launchd runs a job missed during sleep after wake, which cron does not
- Assumption: the server is down while the laptop sleeps, is closed or is off
  - The phone can't open the app or write then (no offline writing)
  - macOS sleeps with the lid closed unless on power with an external display
- The laptop holds the only copy until the offsite remote is set up
- Moving to a VPS later: backup on the laptop, restore on the VPS (the existing runbook); the ts.net URL changes, so the Android app's `server.url` and the PWA install move with it

## Workspaces

```
packages/
  common/       @journal/common    -- crypto contract (browser-safe) + env settings (Node-only). Two entry points: `.` (browser-safe) and `./node` (settings, anything touching `process`/fs; only server/db import it)
  db/           @journal/db        -- piqued connection + queries + migrations (depends: common)
  ui-common/    @journal/ui-common -- shared Vue components, composables
  server/       @journal/server    -- Hono API (depends: common, db)
  client/       @journal/client    -- Vite + Vue app (depends: common, ui-common, server for AppType)
  android/      @journal/android   -- Capacitor shell around the client's phone screens
```

- Root: `package.json` (workspaces, `volta.node` pin), `.yarnrc.yml`, `tsconfig.base.json` (project references), ESLint + Prettier, `docker-compose.yml`
- Everything is project-scoped: Node and Yarn via Volta (`packageManager` pins Yarn; Corepack only in the Docker image), Postgres in Docker
  - Exception: the piqued binary (Rust, own installer), pinned in the README, invoked only through yarn scripts
- Why `common` has two entry points
  - Importing a module runs its whole top-level code
  - A `process`/fs-touching side effect in the browser-reachable barrel breaks the client build (`settings` did this once: `process is not defined`)
  - Node-only code sits behind `./node`, which client/ui-common never import

### `packages/db`

```
packages/db/
  upgrades/       piqued's DAG-based schema migrations
  src/
    client.ts     pg.Pool, smartClient(), upgrade(), closePool()
    index.ts      public exports: closePool, smartClient, upgrade, tables, row types
    postgres.ts   piqued-generated raw per-table types/specs
    tables.ts     piqued-generated TableBuilder per table
```

- `piqued.toml` lives at the repo root; piqued reference lives in `packages/db/CLAUDE.md`
- Call sites use `using client = await smartClient();`
- Two ways to query
  - Generated methods from `tables.ts` for anything ordinary
  - Hand-written `.sql` files for the few queries worth optimizing
- Migrations: `yarn db:new <name>`, `yarn db:upgrade` (latest head; `--version <v>` targets one, `-d` allows a downgrade)
  - A new one is tried with `DB_NAME=journal_e2e`: without it, `db:upgrade` changes the local `journal`, which may hold a real journal
- `packages/server` and the root scripts (`db:upgrade`) consume `@journal/db`

## Data model

```
prompt_group           id, name, description, days (ISO weekdays, empty = only when asked for)
prompt                 id, group_id (ON DELETE CASCADE), position, text, created_at

entry                  id, entry_date (date, UNIQUE), name, body, favorite, created_at
mood                   mood_date (date, PK), value
week                   id, start_date (date, UNIQUE, a Sunday), note (null = none)
recording              id, entry_id, note_id (exactly one of the two, note_id ON DELETE CASCADE), prompt_response_id (null = the entry body or a note; set only with entry_id), path, mime_type, duration_ms (>= 0), transcript (null = none), created_at
prompt_response        id, entry_id, prompt_group_id (null = none), prompt_text, response, created_at, UNIQUE (id, entry_id)
photo                  id (made by the client), entry_id (ON DELETE CASCADE), path (UNIQUE), created_at (when picked)

task                   id, text, done_date (null = not done), planned_date (null = any time), description, location (null = none), checklist (null = none), repeat_every, repeat_unit (both null = doesn't repeat), repeat_on (null = counted from done), repeat_month_day, repeated_from (UNIQUE, ON DELETE SET NULL), number (identity, UNIQUE), time, minutes (1 to 1439, both null = no time, set only with planned_date), notify_minutes (0 to 1440 before time, null = never), created_at
bucket_list_item       id, text, description, location (null = none), created_at
bucket_list_completion id, bucket_list_item_id (ON DELETE CASCADE), done_date
habit                  id, text, minimum (null = none), times_per_week (1 to 7), active, created_at
habit_completion       habit_id (ON DELETE CASCADE), done_date (composite PK)
habit_week             week_id, habit_id (composite PK, both FKs ON DELETE CASCADE), times_per_week (1 to 7)
lesson                 id, text, created_at
note                   id (made by the client), text, updated_at
notification           id (made by the phone), number (identity, UNIQUE), name, time, days (ISO weekdays, never empty), minutes (1 to 1439, null = blocks no time), todos, notifies, created_at
notification_habit     notification_id, habit_id (composite PK, both FKs ON DELETE CASCADE)
event                  id (made by the phone), number (identity, UNIQUE), name, description, location (null = none), start_date, end_date (null = one day), time, minutes (1 to 1439, both null = all day), notify_minutes (0 to 1440 before time, null = never), repeat_every (1 to 999), repeat_unit (day, week, month or year, both null = once), days (ISO weekdays, set exactly when weekly), until_date (null = no end), skipped_dates (empty = none)

app_user               one row, id boolean PK CHECK (id), salt, auth_hash, auth_hash_salt, wrapped_dek, created_at
```

- Every encrypted column carries `CHECK (col ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$')` (`col IS NULL OR ...` when nullable), named `<table>_<column>_ciphertext`
  - The CHECKs were added `NOT VALID`, which only skips rows that existed at migration time: tables start empty on a new instance, so every row is checked on write
  - `habit_text_ciphertext` is valid from the start: the table never held plaintext
- Every referencing column is indexed
- Deleting a parent cascades to its children: a prompt group takes its prompts, a bucket list item takes its completions, a habit takes its completions, week rows and place in notifications, a notification takes its habit rows, a week takes its habit rows

- One entry per day
  - `entry_date` is UNIQUE
  - `createEntry` on a date that has an entry returns the existing one (always 200)
  - Moving an entry onto a taken date is a 409
- Prompts
  - Every `prompt` belongs to one `prompt_group`
  - Adding a group to an entry creates one `prompt_response` per prompt
  - `prompt_response.prompt_group_id` is the set the question came from, NULL if typed onto the entry, older than the column, or its set was deleted
  - `prompt_response.prompt_text` is a snapshot of the wording, not a `prompt_id` FK
    - Editing or deleting a prompt never touches past responses
  - `createPromptResponse` types a one-off prompt straight onto an entry, not from the bank
  - `response` is NULL until answered
- `entry.name` is NOT NULL: the client defaults it to the formatted date ("July 19, 2026") and always sends it encrypted
- `entry.body` is the main text, independent of prompts
- `recording` is voice beside a text input
  - It belongs to an entry or to a note, never both: a CHECK
    - One table: the file, transcript, upload and backup are the same for both
  - `prompt_response_id` NULL: a recording of the entry's journal body, or of a note
  - `prompt_response_id` set: a voice answer to that prompt
    - Only with an `entry_id`, by a second CHECK: the composite key checks nothing without one
  - Composite FK `(prompt_response_id, entry_id)` to `prompt_response (id, entry_id)`
    - The schema refuses a recording whose prompt belongs to another entry
    - `ON DELETE CASCADE`: deleting a `prompt_response` deletes its recordings' rows
  - Several recordings per target are allowed, listed by `created_at`
  - `transcript` is the text of what was said, made on the device on request; the phone's search and its day and week exports read it
  - `path` is a server-generated storage key (a uuid), never client input
- `photo` is a picture of the day: the picked file, byte for byte, encrypted. No mime type: its first bytes say what it is
  - Not compressed again: a JPEG hardly shrinks without loss
  - Its file sits beside the recordings, under the same kind of `path`
  - A day's photos are listed by `created_at`, then `id`
- Bucket list
  - `bucket_list_completion` is one row per time an item was done
- Habits
  - `times_per_week` days, Sunday to Saturday: daily is 7
  - `habit_week` keeps what each week asked for, so a past week shows its goal
  - A stopped habit (`active` false) keeps its history, and no new week asks for it
    - A week whose number it had reached keeps it
  - `habit_completion` is one row per day done: a day counts once however often it is tapped
  - `minimum` is optional: the smallest version that still counts. Doing it is a full tick, nothing records which version was done
  - No streaks: a missed day resets nothing
- Tasks
  - `planned_date` is the day picked for a task. Nothing rewrites it on its own
  - An open task follows along for 6 days after its planned day, then lists under Anytime again: display only, in the client
  - A task can repeat every 1 to 999 days, weeks or months. Ticking it makes the next one, so missed ones never pile up
    - On fixed days (`repeat_on` set): the next is the first fixed date after the day it was done. Moving `planned_date` doesn't move the later ones
    - After it's done (`repeat_on` null): the next is counted from `done_date`
    - `repeat_month_day` is the day a fixed monthly one aims for, so the 31st survives February
    - Unticking deletes the one the tick made, if it's still open. `repeated_from` links the two
    - Today doesn't fill its spare places with a repeating one before its day
  - A task can have a time of day: `time` and `minutes`, together or not at all, and only with a `planned_date`
    - `notify_minutes` is how long before `time` it rings, null for never, and null with no time
    - Clearing the day clears all three, and the task a tick makes gets the same ones
    - The time is the task's own, not an event pointing at it: the day would be kept twice
- Moods
  - `value` is the encrypted level, "1" (rough) to "5" (great), at most one per day
  - A table of its own, not a column on `entry`: a mood needs no entry
  - No screen sets or shows one: those saved appear in the exports
- Weeks
  - Sunday to Saturday, a row each, keyed by its Sunday
  - `note` is what to change after it: an emptied box saves an encrypted empty string
- Events
  - When one thing happens: all day or timed, once or repeating from `start_date`
  - A repeat is every 1 to 999 days, weeks, months or years
    - A weekly one falls on its `days`. Every 2 weeks and more counts weeks from the one `start_date` is in, Sunday first
    - A monthly or yearly one takes the day of `start_date`, or a shorter month's last day, counted from `start_date` each time
  - `skipped_dates` are days left out of a repeating one
  - Only an all-day one that's once has an `end_date`, after `start_date`, and an all-day one never rings
  - The calendar makes and changes them
    - "Just this one" on a repeating one adds the day it was opened from to `skipped_dates`. With no day left, the event is deleted
    - "This and later ones" sets `until_date` to the day before. With no day left before it, the event is deleted
    - A start moved past `until_date` clears it
    - A weekly repeat whose only weekday is the start's moves with the start, unless the event was stored weekly
    - An all-day event given a time starts at "At start", as a new one does
  - The events that were a habit's kept the habit's name as their own. A stopped habit's stopped ringing, its weekly ones ended
- Notifications
  - The phone schedules every one itself, events' and todos' times too: the server never rings
  - A repeating event's rings are planned 14 days ahead. A done todo doesn't ring
  - An event or a todo rings `notify_minutes` before its start, and then says the time after its name. A ring already past isn't planned
  - An event's alarm is placed by the event's own day, not the day it rings
  - A tap on a todo planned for a later day opens that day
  - Android hands a one-off alarm's tap over again at each start: the last one's id and time are kept on the device, never a name
  - A tap that leads to Today's habits sorts their cards again, as a return to the app does
  - Lock takes off the alarms that name a todo or a habit
  - `time` is the phone's local time, with no date or zone
  - Android names an alarm by a number, made from `number`
- Single user, so nothing is owner-scoped

Date/time typing

- Instant ("this moment happened"): `created_at`, server `now()`, `timestamptz`
- Civil date ("the day as experienced"): `entry_date`, `done_date`, `planned_date`, `mood_date`, `start_date`
  - Client sends its local date, stored literally, no timezone math
  - Every `date`, `timestamp`, `timestamptz` leaves `@journal/db` as a luxon `DateTime` in zone `utc`; a civil date is UTC midnight, so the process timezone doesn't matter
  - `DateTime` parameters write as `toISO()`. pg type parsers plus a `yarn patch` of `@piqued/client` (`.yarn/patches`) do both directions
  - The API sends strings: `.toISODate()` for civil dates, `.toISO()` for instants, converted in the server's `toApi*` mappers
  - The client does its date work in `DateTime`, never `Date`

## API surface (all under /api, zod-validated)

Rules

- What a day or a week names is PUT (a habit's day, a mood, a week, its note), and so is a `notes` page; every other update is PATCH (partial)
- Every `:id` is a uuid and every day a `YYYY-MM-DD` with year 1 or later: otherwise 400
- Every error body is `{ error: string }`
  - 400 invalid input, 401 no session, 404 missing row or parent, 409 clash, 413 body too large, 500 anything else
- Request bodies are capped at 1 MB; a recording or photo upload at 50 MB
- Deletes are idempotent: a missing id is still 204
- Free-text fields accept only ciphertext (`v1.` + base64 of at least 28 bytes), anything else is a 400
- Responses carry no `created_at`, except a recording's, a photo's, a task's and a lesson's
- A note's response carries its `updated_at`

Exists today

- `entries`
  - GET all (by `created_at` desc), unpaginated: fine for one user
  - POST create for a date (returns the existing entry if the date has one)
  - PATCH `/:id` (any of `entry_date`, `name`, `body`, `favorite`); a date another entry has is a 409
  - DELETE: also removes its prompt responses, recordings, photos and their files
- `prompt-responses`
  - GET `/entries/:id/prompt-responses`
  - POST `/entries/:id/prompt-responses`: add a one-off typed prompt
  - POST `/entries/:id/prompt-groups`: add a whole group (creates its `prompt_response` rows)
  - PATCH `/prompt-responses/:id` (`response`), DELETE (also removes its recordings' files)
- `prompts`: GET, POST, PATCH `/:id` (`text`), DELETE
- `prompt-groups`: GET, POST (`name`, optional `description`, `days`), PATCH `/:id` (`name`, `days`), DELETE
- `tasks`: GET, POST, PATCH (`text`, `done_date`: a day, or null for not done; `planned_date`: a day, or null for any time; `description`, `location`, `checklist`: ciphertext, or null for none; `repeat`: `{ every, unit, on }` or null; `timing`: `{ time, minutes, notify_minutes }` or null; `next_checklist`: the checklist of the task a tick makes), DELETE
  - A `timing` for a task with no day is a 400. A null `planned_date` clears the timing, whatever `timing` says
- `bucket-list`
  - GET: each item has `completions`
  - POST (`text`, optional `description`, `location`, `id`), DELETE
  - PATCH `/:id` (any of `text`, `description`, `location`; a null clears the last two)
  - POST `/:id/completions`: `done_date` required
  - DELETE `/bucket-list-completions/:id`
- `habits`
  - GET: oldest first, each with `done_dates` ascending and the `weeks` that asked for it
  - POST (`text`, `times_per_week`, `week_start`, optional `minimum`), DELETE (also removes its completions)
  - PATCH `/:id` (`text`, `minimum`, `times_per_week`, `active`; a null `minimum` clears it, the last two need `week_start`)
  - PUT and DELETE `/habits/:id/completions/:date`: both 204 and idempotent; PUT on a missing habit is a 404
- `notifications`
  - GET: every one by `number`, each with its `habit_ids`
  - POST (every field, the client's `id`): a repeat replaces the fields, `number` unchanged
  - PATCH `/:id` (any field; `habit_ids` replaces the whole set), 404 when gone, DELETE
  - PUT `/habits/:id/notifications` (`notification_ids`): the habit in exactly these, 204; a missing habit or notification is a 404
- `events`
  - GET: every one, by first day and time (all-day ones last), then `number`
  - PUT `/events/:id` (`name`, `description`, `location`, `start_date`, `end_date`, `time`, `minutes`, `notify_minutes`, `repeat`: `{ every, unit, days }`, `until_date`, `skipped_dates`, all sent, null for none): creates or replaces under the client's `id`, `number` unchanged, returns the row
    - What the table's CHECKs refuse is a 400
  - DELETE `/events/:id`: 204
- `moods`
  - GET: every row, `{ mood_date, value }`
  - PUT `/moods/:date` (`value`): creates or replaces, returns the row
  - DELETE `/moods/:date`: 204
- `weeks`
  - GET: every row, `{ start_date, note }`
  - PUT `/weeks/:start_date`: gives the current week a row per active habit, 204
  - PUT `/weeks/:start_date/note` (`note`): creates or replaces, returns the row
  - A day that isn't a Sunday is a 400
- `lessons`
  - GET: every row, newest first
  - POST (`text`, optional `id`), PATCH `/:id` (`text`), DELETE
- `notes`
  - GET: every one, the last changed first, ties by `id`, each with `updated_at`
  - GET also gives each `has_recording`
  - PUT `/notes/:id` (`text`, `blank`): creates or replaces under the client's `id`, returns the row
    - One write for both: a save is the whole text, so it can be sent again
    - A note another device deleted is stored again, so what was typed isn't lost
    - `blank`: the text is blank, which only the client can tell
      - With no recording the note is deleted, or not made, and the reply is `null`
  - DELETE `/notes/:id`: the note, its recordings and their files, 204
- `recordings`
  - POST `/entries/:id/recordings`: multipart upload (`audio` ciphertext, `mime_type`, `duration_ms`, optional `prompt_response_id`), 413 over 50 MB
    - 404 when the entry or `prompt_response_id` doesn't exist on it
  - GET `/entries/:id/recordings`: every row of the entry (body and prompts) by `created_at`, each with `prompt_response_id`; the client groups them
  - GET and POST `/notes/:id/recordings`: the same for a note
    - The POST takes `note_text`, an encrypted empty string, in place of `prompt_response_id`
    - A missing note is made with it; a stored note's text is never written
    - A new clip marks the note changed
  - GET `/recordings/:id/audio`: whole ciphertext bytes, no Range
  - PATCH `/recordings/:id` (`transcript`: ciphertext, or null to remove it): returns the row, 404 when missing
  - DELETE `/recordings/:id`: row, then file
- `photos`
  - POST `/entries/:id/photos`: multipart upload (`photo` ciphertext, `id`, `picked_at`), 413 over 50 MB
    - 404 when the entry doesn't exist; an `id` another entry's photo has is a 409
  - GET `/entries/:id/photos`: the day's rows by `created_at`, then `id`
  - GET `/photos/:id/image`: whole ciphertext bytes, cached by the browser for a year as `immutable`
  - DELETE `/photos/:id`: row, then file
- `health`: GET
- `auth`: `GET /status`, `GET /salt`, `POST /setup`, `POST /login`, `POST /logout`
  - Middleware guards every `/api/*` route except `/api/auth/*` and `/api/health`
- Markdown export (a day, a week or all days) is built in the client from decrypted data
  - All three are asked for in Settings, and each saves everything unsaved first
  - It holds voice note transcripts, mood, todos done, bucket list items done and habits, and each week its note
  - The one of all days also holds the notes, their voice notes under them, and lists the notifications and the events
    - An event with its location and description
  - A todo's time stands beside it

The client consumes `hono/client` with the server's `AppType`: types flow SQL (piqued) to API (Hono) to Vue.

## Voice recording flow (feat/voice)

0. A voice strip sits under a day's diary and under each question's answer; the target is the diary (no `prompt_response_id`) or that question
1. Client: `MediaRecorder`, mime picked via `isTypeSupported` (iOS Safari records `audio/mp4`, not webm)
2. Client: measures the duration, `encryptBytes` the whole blob, multipart upload
3. Server: writes the bytes through `Storage` (filesystem under `STORAGE_DIR`), inserts a `recording` row
   - A failed insert deletes the file again
4. Playback: fetch, `decryptBytes`, object URL, `<audio>`
5. Transcribe (on request): fetch, `decryptBytes`, Whisper in a web worker, encrypt the text, PATCH

A note's screen has the same strip, and its clips take the same steps through `/notes/:id/recordings`.

## Client UI

- One set of screens, made for the phone, at any window width
  - Four tabs: Today, Week, Calendar, Lists. Settings, a question set, a question and a note open over them
  - They live under `/journal`, and every other address but login and setup leads to today
- A day, a week and the lists swipe sideways to the one beside, and the lists in their row's order
  - The one beside comes in with the finger, whole. It goes on past half the width or on a flick, else slides back
    - The header and the address change as the finger lifts, then the page slides into place
    - A finger put down during the slide takes hold of it, either way, so no swipe is lost
  - Both neighbors are made once the page is in and left alone. One not made in time is made as the finger reaches it
    - It shows its name while its content isn't in memory
    - Until it's the page shown, it takes no tap and changes nothing outside itself
  - What moves sideways itself, a focused text box, an open dialog, a recording and a voice note being turned into text keep the finger
    - So does a finger that rested on a row it can hold, or is selecting text
  - A day and a week have arrows too where there's no touch screen
  - With less motion asked for, the page still follows the finger, and lands without a slide
- What may be opened next is kept in memory, so it opens at once
  - Once the first screen has asked for its own, every list the screens share is loaded
  - Once a day is in, so are the answers, voice notes and photos of the three days on each side
    - The images too, of the one day on each side
    - Nearest first, none of a day to come, and only while nothing else is asked for
  - What shows from memory is asked for again behind it
  - A load ahead that fails says nothing: the screen asks again when opened
  - Nothing of it is stored by the app: Lock and a lost session drop it
- A day, one to come and Week show nothing under the header until all of it is in, then the whole screen
  - "Loading..." after 0.4 seconds. No heading stands over an empty card
  - A part that failed says so in its place, with "Try again", and holds nothing else up
- A day, a week and a list open where they were left, by a swipe, an arrow, Back or a link
  - A tab's tap starts at the top and forgets every place. So do a new date and Lock
  - Month starts at the top. Back from what was opened over any screen finds it as it was
  - Places are held in memory alone
- Weekdays, wherever picked: a finger drawn across them sets those from the first to the one under it to what the first became
  - A day the finger has come back from is again as it was
- A form fills the screen and stands still: its title on top, its fields scrolling, its buttons under them, above the keyboard
  - A question with a few answers and a pick from a list stay small dialogs in the middle
  - An open photo fills the screen: its title on top, its buttons under it, the photo whole between them
    - Zoomed, both go and the photo has the entire screen, under the phone's bars too
  - Past a phone's width a form keeps to that width, and a tap beside it leaves it
- A form for something new starts with the cursor in its first box that takes text
  - Another kind picked there starts without it, so no keyboard comes up
- The forms of a todo, an event, a notification, a habit and a bucket list item open nearly empty: the name, with grey text in place of a label
  - What a form always has is on top. Under it one line of options, icon over word, which never changes
    - An option with something set is rose and bold
  - A tap on an option puts its row under the line, and nothing above moves. On one that's set, it goes to the row
    - A row stays until the form closes, emptied or not. A form opened again shows only what's set
    - A tap never raises a keyboard that's down. With one up, the cursor goes to the new box
  - Location, details, checklist and smallest version are the text box itself, beside its icon
  - Repeat, habits, notifications and a notification's days are words, opened by a tap, one at a time
    - A row with something that keeps the form from saving is shown, says what, and is scrolled into view
  - A day, a time and how long before to notify are never opened either: the value is what's tapped
    - A date or time in words, with Android's own picker one tap away. An emptied one keeps its value
    - A todo's day is picked by "Pick" itself, beside "Today", "Tomorrow" and "None"
    - A todo's time, once added, asks for its start at once, and a cross takes it off
    - "Notify" is Android's list, there whenever there's a time, "None" among its choices
  - Only a changed value is a change: a row opened and left, or added and left empty, asks nothing on Cancel
- Daily flow: `/` opens today's screen. The first thing written on a day creates its entry (no duplicate per date)
  - Today's line for the next thing with a time stays for the visit once there: "Nothing more today" once nothing is left
    - Not there as Today opens, it doesn't come in later, but to say the calendar didn't load
    - Back after half an hour, or on a new date, is a new visit
- Unlocking starts with the cursor in the passphrase box
- Ticks, choices and switches dim while pressed, as buttons do
- On a question, "Previous" and "Next" or "Done" are a foot under the answers, above the keyboard
  - With the keyboard up, "Previous" and "Next" keep it up, the cursor in the box coming. No count of questions
- Question sets are under Lists. A day shows the sets for its weekday or with an answer, and "Another set" opens any other
- A day's Diary holds its text, voice notes and photos
- Lists has five places in a row: Todos, Habits, Bucket, Questions, Notes
  - Notes holds two lists, notes and lessons, picked on top of it
  - The tab opens the list used last, kept on the phone. A link opens the list it names
  - The switch stands still over the lists as they swipe and scroll
- Notes are under Lists, each a screen of its own, named by its first line
  - Its screen has a box for the name, up to the first line break, and one for the rest, then its voice notes
  - A note of voice alone is kept, and listed as "Voice note"
  - An emptied one with no voice note is deleted. Its bin deletes it with its voice notes
  - Search finds a note by what was said in one too
- The bucket list is on a day only with something ticked on it, or when it didn't load
- Voice: a strip (record button, that target's recordings with play/transcribe/download/delete, each note's text under it) under the diary and under each answer
  - `PhoneDayPage` provides the shown day's recordings, each strip filters its own
- Todos: a day lists a few, Lists has all by day: Earlier, Today, Coming up, No date
  - Week lists them under its seven days: a day gone its done ones, today those and its open planned ones, a day to come its planned ones
  - A todo's dialog picks its day: today, tomorrow, no day, or a date
    - With a day it can have a time: start and end. Adding one to a todo with no day makes it today
      - It starts at the next quarter hour, 11:45 PM at the latest, and ends an hour later
      - Neither box stays empty, and the end moves with the start
    - With a time it can notify: at its start, which it does when the time is added, or 5 minutes to 1 day before
      - Another stored number of minutes is shown and kept
      - A moment already gone is said to be past, and saving works
    - Its row says the time, unless it's carried over from an earlier day
- Habits are on Today, in Week and under Lists
  - A habit's minimum, when set, shows under its name
  - Its form holds the name and days a week. The minimum and its notifications are options
  - Notifications are under the habits in Lists
  - One listing two or more things says how many, closed: "3 to do: Floss, Pills, Stretch". Opened, one a line, no count
- Week: a tab with the week's seven days and their todos, habits, last week's note and a box for what to change next week
  - A week to come has only last week's note and its days
- Calendar: a tab with three views, 1 day, 3 days and Month. It opens on the one used last
  - 1 or 3 days are columns of hours, a year each way. Month is the search, a month grid and the favorites
  - A day tapped in the month grid opens 3 days from it, and Back returns to Month
    - A day past the columns' year opens its page, as search results and favorites do
  - A long press on a day in the month grid opens its page, a day to come too, and Back returns to Month
    - A favorite day is marked in the grid. The day's own screen sets it
  - Today's name over its column is filled, and its column faintly tinted
  - A swipe is sideways only within 30 degrees of level, else the hours scroll
    - The columns follow the finger one to one. Let go slowly, they slide to the nearest day, however many were crossed
    - Let go fast, they slide a screen on from where the swipe began, 1 day or 3, in the way the finger was going
      - Fast is the finger's speed over its last 100 ms
      - Already past a screen, they go to the next whole day
      - Flicked back against its own swipe, to the day it began on
      - A swipe that caught a slide counts from where that slide was heading
    - A finger put down during the slide catches them where they are. Lifted with no swipe, they slide on to where they were heading
    - A finger goes one way, sideways or up and down, until it lifts
    - With a keyboard, the arrow keys move them
  - Two fingers zoom the hours, from a whole day on the screen to twice the usual height. Kept on the device
  - All-day events are a thin line until opened, then three lines at most, which scroll
  - The heads are short: a day's name is 32px tall, an opened all-day line 24px
  - The same event in two of the phone's calendars is shown once: same title, all day or not, start and end
    - Two in one calendar both stay. An untitled one is never the same as another
    - The one kept: not declined, then with a place or description, then by calendar name and id
    - Calendars under one name can't be told apart, so each is taken to hold its share of the copies
  - The journal's events and todos are rose, notifications lavender
  - Times show as AM and PM, exports too. They're stored as `HH:mm`
  - A day to come holds only the todos planned for it, and a button to see it in the columns
    - A tick there is dated today
  - The phone's Google events, the journal's events, todos with a time, and notifications with a length
    - A notification is drawn on none of the days gone
    - All-day events are in the strip, with Google's
  - A tap on an empty hour, today or later, draws a box of one hour, from the half hour at or before the tap
    - Dragged to move it, to another day on the screen too, or by a handle to size it, in steps of 15 minutes
    - A finger on the box moves nothing else. A tap on another empty place moves the box, its length kept
    - Over the tabs: a cross that drops it, its day and times, "Create". Android's Back takes it away too
  - "Create", or a tap on the opened all-day strip, opens one form with Event, Todo or Notification on top
    - A line under the choice says which it is, and the title follows. Name, day and time stay when it changes
    - So does what two kinds both have: location, description, how long before it rings, and a repeat both can hold
      - A notification holds every week on picked days, or every day
    - What the other kind can't hold is kept until the dialog closes. Save stores what the chosen kind has
    - Closing asks when anything was typed under any of the three
    - Each is that kind's own form. A todo made here is a new one
    - An event's day and times are two rows: the day with "All day", then a start and end, or until a last day
      - It repeats never, daily, weekly on picked days, monthly or yearly, every so many, and can notify unless all day
  - A tap on an event opens its form, to change or delete it. A repeating one's change is for all of them, days gone too
    - Deleting a repeating one asks "Just this one", "This and later ones" or "All of them"
  - A notification is one form, saved whole, the same from its box here and its row in Lists
    - Its name, time and days, a "Notify" switch, its habits, and "Today's todos" as a switch of its own
    - "Show in calendar", under the start, adds the end. Off for a new one, on when made in the calendar
    - Its switch in Lists still saves as it's tapped
  - Opening and saving a form untouched writes nothing
  - No box has a tick: ticking is on the day and in Lists. A done one is struck through and paler
  - A box is as long as what it holds, 15 minutes at the least, at every zoom
  - It shows whole lines only: the title's first, then the times when they fit after it
    - Zoomed out until not one line fits, it has no text
  - The line at now has a dot at its left end
  - What didn't load, or can't be read, is said above the columns
  - An event opens to read. Its text is someone else's: shown as plain text, only `https` addresses as links
    - "Open in calendar" opens it in the phone's calendar app, on that day of a repeating one
    - An app installed earlier doesn't show it
- Today has a line under the day's name: the next event, todo with a time or notification with a length that starts before midnight, none done. It opens the calendar
- On this day: a line at the bottom of a day linking to a month ago and to the same day in earlier years
- Component breakdown and the `api.ts` pattern: `packages/client/CLAUDE.md`
- Server conventions: `packages/server/CLAUDE.md`

## Phases

Done

1. Scaffold: workspaces, tsconfigs, ESLint/Prettier, Docker Postgres, typed RPC end to end
2. DB core: `packages/db`, initial schema via piqued upgrades
3. Journal core: entries CRUD, master-detail UI
4. Questions: prompt bank, preset groups, add group to entry, one-off prompts (plus tasks, tags and bucket list)

Roadmap, one branch per phase, linear stack (each branch needs the one below)

`chore/untrack-claude` > `docs/hosted-plan` > `feat/auth` > `feat/e2e-encryption` > `feat/voice` > `feat/hosting` > `feat/pwa`

- `chore/untrack-claude` (done)
  - `.claude` untracked, playground excluded from typecheck
- `docs/hosted-plan` (this doc)
  - Rewrites PLAN.md for the hosted, E2E direction
- `feat/auth`: one user, a passphrase, a session cookie
  - Migration `app_user`: the schema refuses a second user
  - Routes: `GET /auth/salt`, `POST /auth/setup` (only while no user exists), `POST /auth/login` (signed cookie + `wrapped_dek`), `POST /auth/logout`
  - Cookie: `HttpOnly`, `Secure`, `SameSite=Strict`, with expiry
  - Middleware on `/api/*` except `/api/auth/*` and `/api/health`
  - `SESSION_SECRET` added to `settings` (required in prod)
  - Client: `LoginPage`, `SetupPage`, router guard, "Lock" action (clears cookie + IndexedDB key)
  - Assumptions
    - No login rate limit: Tailscale is the outer wall
    - Signed cookie, not a session table: log out everywhere by rotating `SESSION_SECRET`
- `feat/e2e-encryption`
  - Crypto module in `@journal/common` (browser-safe entry): `deriveKeys`, `wrapDek`/`unwrapDek`, `encryptText`/`decryptText`, `encryptBytes`/`decryptBytes`
  - `packages/client/src/api.ts` encrypts on write and decrypts on read, so components and composables stay untouched
  - Server-side text logic that moves
    - Migration drops `tag.name UNIQUE`; the client dedupes tags
    - Markdown export moves to the client, plus an "Export entries (text)" decrypted file
    - Every `orderBy` on an encrypted text column (`tag.name`, `prompt_group.name`) becomes a client sort
    - `COMMENT ON COLUMN` updated for the encrypted columns
  - Existing local data was migrated once by an `encrypt-existing` script, deleted on 2026-11-14 after the first deploy
- `feat/voice`
  - Recorder and player in `ui-common`, a `VoiceNotes` strip under the entry body and under each prompt
  - `Storage` interface (filesystem, `STORAGE_DIR` setting)
  - Audio is fetched whole: no Range-request handler
  - Assumption: recordings are minutes long, not hours, so single-shot GCM, no chunking
- `feat/hosting`
  - See Hosting: `serveStatic`, Dockerfile (Node 24, start = `tsx` runs `scripts/db-upgrade.ts` then the server, no yarn), `docker-compose.prod.yml`
  - README runbook, commands first
  - Nightly backups to `backups/` on the VPS
  - First deploy from a dump of the migrated local DB
- `feat/pwa`
  - `vite-plugin-pwa`: manifest, icons, service worker caching the app shell only
  - Assumption: no offline writing
  - Phone layout under ~700px: sidebar becomes its own screen at `/entries` (list, then detail), entry/prompts split stacks using `Tabs.vue`
  - Check mic permission in standalone mode on iOS
  - Breakpoint is one SCSS mixin (`phone` in `ui-common`), 700px wide: a phone in landscape gets the desktop layout

Done since: the `review/*` sweep (db, datetime, common, server, auth, client, ui-common, ops, tests, docs)

Next: laptop hosting, then a phone journal mode, then the Android app

`review/docs` > `docs/native-plan` > `feat/laptop-hosting` > `feat/start-day` > `feat/phone-shell` > `feat/phone-questions` > `feat/phone-lists` > `feat/phone-calendar` > `feat/android`

- `feat/laptop-hosting`
  - `name: journal-prod` in `docker-compose.prod.yml` (see Laptop hosting)
  - README: a "Host on this Mac" section, commands first: Tailscale app, `.env.prod`, compose up, `tailscale serve`, Docker at login, the sleep caveat, the first-run migration of the local dev journal into the prod stack (same steps as the VPS first deploy, both on one machine)
  - Nightly backup via a `launchd` plist in `scripts/` (runs missed jobs after sleep), install command in the README
- `feat/start-day`: starting a day asks which question groups it gets, on laptop and phone
  - `StartDay` component: date heading, prompt groups as toggle chips, "Start"
    - Start reloads the list (another device may have started the day), creates the entry with `useEntries.createEntry(date)`, then calls `api.entry.addPromptGroup` per chosen group
    - Last choice remembered with `usePersistedRef` and preselected
    - Zero groups allowed (journal-only day)
  - Laptop: `HomePage` (`/`) and the sidebar's Today/date picker show `StartDay` when the day has no entry, instead of auto-creating
  - Reuses the group list/attach calls `PromptsPanel`'s Add group picker already uses
- `feat/phone-shell`: routes and layout for the phone's journal mode, same client
  - Routes under `/journal`
    - `/journal` -> today
    - `/journal/:date/entry`, `/journal/:date/questions/:index?`, `/journal/:date/todos`, `/journal/:date/bucket`, `/journal/calendar`
    - A day with no entry shows `StartDay` on any day-scoped tab
  - `PhoneLayout` replaces `App.vue`'s sidebar and tabs for `/journal/*` (route meta flag, like `listScreen`)
    - Date header: tap opens the calendar, prev/next day arrows
    - Bottom bar: Journal, Questions, Todos, Bucket list, Calendar; lucide icons, 44px targets, safe-area padding
  - Journal tab: `EntryBodyEditor` body + its `VoiceNotes` strip, autosave as today
    - Name and date editing stay on the laptop
  - Same auth guard, setup and Lock as the full app; phone layout only, no desktop variant
- `feat/phone-questions`: the Questions tab
  - One prompt response per screen in a horizontal CSS scroll-snap pager (no gesture library)
    - Prev/next buttons and an "n / total" indicator
    - `:index` in the route keeps position on reload and back
  - Each screen: prompt text, answer box (`PromptResponseItem`'s draft + autosave), that prompt's `VoiceNotes` strip
  - Unanswered prompts marked in the indicator
  - Empty state when the day has no questions: "Add questions" opens the `StartDay` group picker on the existing entry
- `feat/phone-lists`: Todos and Bucket list tabs
  - Todos: open tasks with a tick that sets `done_date` to the selected day, a "done this day" section, `AddRow`, an `IconButton` delete
  - Bucket list: items with "done this day" ticks (completions) and `AddRow`
    - Tag filtering and management stay on the laptop
  - Reuses `useTasks`, `useBucketList`, `TaskItem`, `BucketListItem` where props fit, otherwise thin phone variants
- `feat/phone-calendar`: the Calendar tab, also the entry list and search
  - Month grid (luxon, no calendar library)
    - Days with an entry get a dot, from `useEntries().entries`
    - Tap a day opens its Journal tab, or `StartDay` when it has no entry
    - Month prev/next, today highlighted
  - A List toggle on the same screen: entries newest day first
  - Search is client-side over the decrypted entry names and bodies already in `useEntries`
    - The server can't search ciphertext
    - Assumption: prompt answers are not searched (not loaded globally)
- `feat/android`: a Capacitor shell, new workspace `packages/android`
  - `server.url` = the instance's ts.net URL + `/journal`: the app loads the live journal mode
    - Same origin as the server, so the session cookie, WebCrypto and the IndexedDB key work as in the browser: no token auth, no CORS
    - Client changes reach the phone on reload; only shell changes need a new APK
    - Cost: the app needs the server reachable to open, like the PWA's writes already do
  - `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` in the manifest; Capacitor's web chrome client asks for the runtime permission on the page's first mic request and grants it
  - Hardware back: Capacitor core has no back handling, so a small `MainActivity` callback walks the web view history and exits at the first page
  - App icon and name from the existing PWA assets (`@capacitor/assets` from copies of the SVG)
  - `JOURNAL_URL` env var is read at `cap sync`; sync fails if unset, no URL is committed
  - `server.errorPath` shows a local "is Tailscale on?" page when the server is unreachable
  - The owner builds and sideloads the APK with Android Studio (no Play Store)
  - Assumptions
    - Tailscale is on on the phone
    - One instance URL baked in at build time; changing hosts (laptop -> VPS) means re-running sync with the new `JOURNAL_URL` and rebuilding
  - Not now: iOS (Xcode, 7-day free provisioning or a $99/yr account)

Next, in branch order

`feat/tailscale-button` > `feat/download-recording` > `feat/reminder` > `feat/habits` > `feat/task-days` > `feat/mood` > `feat/look-back` > `feat/many-reminders` > `feat/habit-minimum` > `feat/quiet-return` > `feat/transcribe`

- `feat/tailscale-button`: built, awaiting the owner's check on the phone
  - "Turn on Tailscale" in the Android app, and recovery without losing typed text
- `feat/download-recording`: built, awaiting the owner's check on laptop and phone
  - A download button on every voice note, saved through "Save as" in the Android app
- `feat/reminder`: built, awaiting the owner's check on the phone
  - A daily "Time to journal" notification in the Android app, 11pm unless changed
- `feat/habits`: built, awaiting the owner's check on laptop and phone
  - Habits with a weekly target at the top of Todos, with a "Block time" link to the calendar
  - "Block time" in the Android app needs a new APK
- `feat/task-days`: built, awaiting the owner's check on laptop and phone
  - A day can be picked for a task, and an unfinished one follows along for a week
- `feat/mood`: built, awaiting the owner's check on laptop and phone
  - One tap a day for how it felt, 1 to 5, encrypted, shown as colour on the phone Calendar
- `feat/look-back`: built, awaiting the owner's check on the phone
  - A week view on the phone Calendar with a box for what to change, and "On this day" on the Journal tab
- `feat/many-reminders`: built, awaiting the owner's check on the phone
  - A list of reminders in the Android app, each with its own time, text and days
  - Needs no new APK after `feat/reminder`'s
- `feat/habit-minimum`: built, awaiting the owner's check on laptop and phone
  - An optional smallest version per habit, such as "one page", that still counts as done
- `feat/quiet-return`: built, awaiting the owner's check on laptop and phone
  - After time away, the phone opens on one small step instead of everything that waited
- `feat/transcribe`: built, awaiting the owner's speed check on the phone
  - A "Transcribe" button on a voice note, English only, run on the device

Then the phone's screens on one shared kit, in branch order

`client/shared-parts` > `db/bucket-details` > `client/named-notifications` > `client/day-from-the-kit` > `client/week-and-past` > `client/roses` > `dev/kit-docs`

Built, awaiting the owner's check on the phone

- One kit: every phone screen uses the same rows, sections, add rows, dialogs and pickers
- Today: a name for the day, the bucket list, each habit's week, and a button that makes the day a favorite
- Week: habits drawn day by day, days that open, and the coming todos as rows
- Lists: bucket list items hold a description and a location, habits say which notifications they are in
- Past: a clearer search, the calendar, then Favorites
- Drawings from seed to rose for habits and marks, each with one meaning
- `bucket_list_item` gains `description` and `location`
- A notification has a name, in place of its words, and optional minutes
- Dropped: page options, planning a day from Week, the month's list in Past

Then notes, in branch order

`db/notes` > `client/notes`

Built, awaiting the owner's check on the phone

- A list of their own, and a screen for each note that saves as it's typed
- Search on Past finds them, and the export of everything holds them

Then the calendar

`client/calendar-days` > `client/calendar-tab` > `client/next-event`

Built, awaiting the owner's check on the phone

- The day columns, in place of the list of events in Settings
- The Calendar tab, in place of Past, which is its Month view
- Days to come open, with their todos
- Today's line for the next thing, and Week as one list of its days

Then events of the journal's own

`db/events` > `client/events`

- `block` became `event`, renamed with its rows and numbers, and todos gained a time
- The calendar's form makes events, todos and habits' events, and a todo's form has a time

Later, separate item

- DB-backed server tests (`.claude/todo/domain-server.md`)

## Decisions log

- Timezone: client sends its local date (see Date/time typing)
- Past entries are freely editable
- No hand-duplicated request/response types in `common`
  - Zod validation schemas live server-side, next to the domain logic
  - Output shapes come from structural inference on both ends (piqued types server-side, `InferResponseType` client-side)
  - `common` holds only genuinely shared hand-written code (crypto, settings)
- Entries use full-replace PUT, not PATCH
  - One call always sends `entry_date` + `name` + `body`
  - Since replaced: a PATCH of the fields that changed
  - Opening a day (`/`, Today, the date picker) creates the entry with `name` = the formatted date
- Schema is three flat relationships, not a polymorphic `entry_item`
  - `entry.body`, `recording.entry_id`, `prompt_response`, plus `recording.prompt_response_id` for a prompt's voice
  - A prompt belongs to exactly one group
- Snapshot, not reference: `prompt_response.prompt_text` is copied at attach time
- 2026-11-10: voice beside every text input
  - A recording targets the entry body (`prompt_response_id` NULL) or one prompt, enforced by a composite FK
  - Supersedes the earlier "no audio responses to individual prompts"
- One entry per day: `entry_date` UNIQUE
  - Lets tasks and the bucket list link to a day implicitly
  - Supersedes the earlier "a day can have several entries"
- Config: one typed `settings` object in `packages/common`
  - One zod schema, parsed from `process.env` once at import time
  - The only way app config is read
  - Zod coercion covers value conversion, so zod is the single validation idiom
- 2026-11-09: E2E encrypt every free-text column
  - The server never sees plaintext, backups and the host included
- 2026-11-09: VPS + Tailscale, no public ports
- 2026-11-09: PWA first, native only if it falls short
- 2026-11-09: key remembered per device as a non-exportable `CryptoKey` in IndexedDB
- 2026-11-09: existing local data is real
  - A one-time script migrates it, nothing is wiped
- 2026-11-09: implementation is done by Sonnet subagents
- 2026-11-10: data-model review
  - Keep the composite recording FK: the schema refuses a link to another entry's prompt response
  - Keep `bucket_list_completion` as one row per time done
  - No `UNIQUE (group_id, position)`: the server assigns max + 1, single user
  - Dropped `prompt.archived` (no UI, deleting a prompt is already safe) and `recording.size_bytes` (nothing read it)

- 2026-11-10: a native app with reduced functionality
  - Journaling and creating an entry only; configuration stays in the browser app on the laptop
  - Android first
  - Capacitor shell loading the server's journal mode (`server.url`), not a bundled client
    - Rejected: a bundled client calling the server cross-origin -- needs token auth and CORS for no gain while offline writing is out
    - Rejected: a Swift/Kotlin or React Native rewrite -- would redo the crypto contract and the encrypt/decrypt layer
- 2026-11-10: host on the owner's laptop now, move to a VPS later
  - Accepted: no journaling from the phone while the laptop sleeps
- 2026-11-10: phone journal mode shape
  - Bottom bar: Journal, Questions, Todos, Bucket list, Calendar
    - The calendar screen also holds the entry list and search
  - Questions: one per screen, swipe or prev/next
  - Each question and the journal body have their own voice button
  - Starting a day asks which question groups it gets, last choice preselected
    - Restores what the review's client reshape removed: `/` auto-created today with no groups
  - Calendar marks days with an entry
  - Search is client-side over entry names and bodies
- 2026-12-24: time blocks live in Google Calendar, the journal only links out (a "Block time" button on a habit)
  - No calendar of its own
    - Replaced from 2026-12-27: the journal has its own, and time blocked in the journal stays there
  - Replaced from 2026-12-27: the journal reads events from the phone's own calendar store, where Google's sync puts them
    - Never from Google's servers, with a Google sign-in or through the journal's server
- 2026-12-24: habits are one kind, N days a week (daily = 7)
  - Shown on Today, in Week and under Lists
  - No streaks: a missed day resets nothing
- 2026-12-24: voice notes are transcribed on the device (English), with the model served by the journal's own server
  - Whisper base.en, 8-bit, on WebAssembly through `@huggingface/transformers`; no WebGPU
  - One thread: more needs cross-origin isolation headers
  - Trial: 45 s of speech took 8 s on one Mac core, every word right
  - Fallback if the phone is too slow: whisper-tiny.en, about twice the speed
  - The phone's search and its day and week exports read transcripts
- 2026-12-24: a daily reminder is a notification scheduled on the phone, so it fires with the server unreachable
- 2026-12-24: also planned: a day per task with display-only rollover, a mood per day, a weekly look-back, on this day
- 2026-12-24: Tailscale is switched on from the app through Tailscale's own Android intents
- 2026-12-24: an unfinished task follows its planned day for one week, then returns to Anytime
  - After a break, the owner must not come back to a pile of overdue tasks
  - Display only: `planned_date` keeps the picked day
- 2026-12-24: looking back
  - One box a week for what to change, shown again the following week
  - A past week lists the habits it asked for or saw done, so a new habit isn't in old weeks; no streaks, no failure styling
- 2026-12-24: several notifications, because deciding what to do is the hard part when tired
  - One kind: a name, a time, days, optional minutes, and any of today's todos and habits
  - Its title is the name, and what it lists is under it, so it can be acted on without opening the app
  - Nothing mentions a missed day
- 2026-12-24: a habit can have a minimum, and doing it is a full tick
  - A tired day still counts
  - No second kind of tick, no partial state
- 2026-12-24: after 3 days away one small step is shown
  - Nothing counts what was missed
  - Everything else is one tap away
- 2026-12-25: a todo can hold a description and a location, both encrypted
  - A tap on the location opens Google Maps, so Google sees that place only then
  - No address suggestions while typing, which would send every letter to a maps service
- 2026-12-25: backups are copied to a private Google Cloud Storage bucket with rclone
  - Google Cloud rather than Google Drive: photos could use the same storage
  - The key the backups use can add and read but not delete or overwrite, so a backup run can't wipe the copies
  - The owner's own Google login can, so setup signs it out
- 2026-12-25: the bucket list has no tags, and their tables are dropped
  - A table nothing reads misleads
- 2026-12-26: a todo can repeat, and only ticking it makes the next one
  - Nothing is made ahead or on a timer, so missed ones never pile up
  - Fixed days or counted from when it's done, picked per todo: rent and watering plants differ
  - The repeat rule and its dates are plaintext: the server works out the next date
- 2026-12-26: only the phone's screens are kept, since the owner uses nothing else
  - Moods can no longer be set, those saved stay in the exports
- 2026-12-27: a backup copies each stored file once a month, not every night
  - Photos are coming, and a nightly archive would copy every one again
  - One folder of files kept for good lost: deleted files would then stay in Google for good
- 2026-12-27: photos are encrypted files beside the database
  - In the database, every nightly dump would hold each of them again
- 2026-12-27: a long press on today's screen holds a todo or habit, which stands out where it is
  - Not a list of its own: Today had enough to read through already
  - Kept on the phone for that day only, as ids, and never sent to the server
- 2026-12-27: today's habits are in two groups, those that can't wait first, in two cards with no headings between them
  - A gap inside one card read as poor spacing
  - One can't wait when the days left in its week, today included, are no more than the days it still needs
  - Today's own tick isn't counted, so ticking never moves a row
- 2026-12-28: a habit whose first notification today hasn't come yet has a third card, last, by time
  - The owner: pills for the night "just take up space" among what can be done now
  - A silent notification counts: it says when
  - Rows change card only when Today opens or the app comes back to it, never by a tick
- 2026-12-27: the bucket list is on a day only when something was ticked on it
  - Ticking and adding happen in Lists: a day had too much to scroll through
- 2026-12-27: a day's photos are part of its Diary, with no heading of their own
- 2026-12-27: exports are in Settings, not at the bottom of a day or a week
  - Each saves everything first, so something unsaved on another day stops it
- 2026-12-27: notes are a table of their own, one page of text each, its first line its name
  - Not lessons: a lesson is shown back with a day, a note is only looked up
  - Not a day's page: a note belongs to no date
- 2026-12-29: a note takes voice notes, in the `recording` table beside a day's
  - Not a table of its own: a voice note is the same thing in both places

## Noted, not built

- No ciphertext type brand
  - Every encrypted column is covered by `api.ts` today
  - A brand would only matter once a column is added outside it
- `GET /entries` returns every body, and the export makes one request per entry
  - Fine at one user
- A session that expires mid-edit loses the text typed since the last autosave
  - Keeping it would mean plaintext drafts on the device
