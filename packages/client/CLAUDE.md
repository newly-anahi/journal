# packages/client -- Vite 8 + Vue 3.5, installable PWA

The journal's web app. Two sets of screens over the same data: the full app at `/`, and a simpler one for the phone at `/journal`, which the Android app loads.

Composition API, `<script setup lang="ts">`, vue-router 5.

## Where things live

- `src/api.ts` -- the only file that talks to the server
  - Encrypts free text on write, decrypts on read: everything past it handles plaintext
  - A 401 outside the auth routes sends the user to `/login`
- `src/shell.ts` -- the only file that talks to the Android shell and its plugins
- `src/drafts.ts` -- what the server doesn't have yet, see Saving
- `src/keyStore.ts` -- the encryption key kept on this device
- `src/download.ts` -- every saved file goes through it: a browser download, or "Save as" in the Android app
- `src/router.ts` -- every route, and the guard (setup, login, status-load failure)
- The rest of `src/` -- mostly logic without Vue, like which todos a day shows
- `composables/` -- one `use*` per feature
  - Entries, tasks, habits, moods, week notes, the bucket list and the phone's question sets are each one list, shared by every screen
  - An entry's answers and voice notes load with that entry
- `layouts/` -- `PhoneLayout`, the frame around every phone screen
- `components/`, `pages/` -- a name starting with `Phone` is only for the phone's screens

## Flow

1. The router guard loads auth status; a failed load shows a retry screen
2. An unlocked app loads the entries list, and sends the voice notes this device still holds
3. `/` goes to today's day screen, `/journal` to the phone's
4. In the full app, a day with an entry opens it
   - A day without one shows `StartDay`: pick question groups (last choice remembered), then Start creates the entry and attaches the groups
5. An entry page shows the body editor and panel tabs (questions, tasks, bucket list)
   - Panels stay mounted once opened, so a tab switch keeps state and recordings in progress
6. Editors type into local drafts and autosave; the shared list updates only after a save succeeds

## Phone

- Four tabs: Today, Week, Todos, Past
  - Settings, the question sets and a question open over them, with a Back of their own
- A day is one screen: to do, habits, questions, diary, then links to the same day a month and years ago
  - Its first line, answer or voice note creates the entry, so looking at a day stores nothing
  - Today fills up to five todos with other open ones, and hides a habit whose week was done before today
  - Every question set shows on every day. A question is stored on the day once answered
- Week: last week's note, what was done, a note for next week, and this week the seven days ahead
  - A past week lists only the habits done in it: a new habit didn't fail in old weeks
- Todos: every open one by day, or the bucket list. A tick counts for today
- Past: a month grid, and a search over names, diary, answers and voice texts
  - Answers and voice texts load when the search is first used
- Settings: notifications, question sets, theme, export, Lock
- Android's Back closes what is open on top, then steps back toward today
  - From today it sends the app to the background, never closes it: unsaved text lives in the page
- Each return to the app loads the lists again and renews the session. On a new date it opens today
- Signed out: login leads back to the phone's screens

## Saving

- A draft is anything the server doesn't have yet: typed text, and on the phone also ticks and day changes
  - Saved once typing pauses, and when the page is hidden
  - Kept until the save works, its editor open or not. One that failed goes out again once the server is reachable
  - In memory only: a page reload loses it
- Writes to one entry, task or draft run one at a time, so a late response can't put old text back
- An entry's save holds only the fields that changed
- The phone's diary, answers and week notes keep what another device added since the box showed them
- A voice note is kept on the device, encrypted, until the server has it
  - Sent again by itself, a page reload included. It carries its own id, so a repeat stores nothing twice
  - Leaving the screen stops a recording and saves it. On the phone, so does hiding the app
- A strip above the screen says what failed to save, with "Try again"
- Lock drops every draft and voice note not sent yet. The phone's Lock saves first, and asks before losing anything

## Losing the server

- A `fetch` with no response marks the server unreachable, any response marks it reachable
  - No reply within 15 seconds counts as none
  - A POST has a limit only where sending it again is safe: the server may have stored the first
- While unreachable
  - Boot (status failed to load): `ConnectionHelp` replaces the error, and the status is retried once reachable
  - Phone, mid-use: `ConnectionHelp` is a banner, and the screen stays as it was
  - Checked again on "Try again", and when the page becomes visible
- What failed to load has its own "Try again": every part of a phone screen, and the full app's entries, tasks, habits and moods
- The Tailscale buttons show only inside the Android app

## Transcribing

- `transcribe(blob)` decodes the audio on the main thread, then starts a worker that runs Whisper
- A new worker per run, ended after it: the engine holds around 1 GB
- Nothing comes from outside: the model from `/models/`, the engine's two files from the build
  - The library keeps both in the Cache API (`transformers-cache`), so the download happens once
- `vite.config.ts` swaps the library's WebGPU engine for the plain WASM one
- The worker chunk, the engine and the model are never precached
- One run at a time for the whole app; leaving the entry or the phone's day, deleting the note or "Cancel" aborts and saves nothing
  - A save already sent still lands
- Whisper can hear a word in silence ("you"), so a silent note may get a text rather than "No speech found"

## Notifications

- The phone schedules them itself, so they fire with the server unreachable
- Settings are per phone, in `localStorage`: the server never knows
- Reminders: a time, a text (the notification's title), ISO weekdays and on/off
  - One weekly notification per reminder and day, so yesterday's, still showing, doesn't silence today's
  - Scheduling an id clears it from the shade: `shell.ts` skips one that is showing and unchanged
- Morning list: the todos of each of the next seven mornings, off by default
  - As this phone last knew them: a todo added elsewhere shows after the app is next opened
  - Lock and a lost session clear it, since its texts are for whoever is unlocked
- Android refuses notifications: the reminder or list just turned on goes back off, the others stay on
- A tap on one opens today
- Exact alarms not allowed: Settings says reminders can be late and opens Android's setting on a tap
- Every page load schedules the reminders again: a force stop drops alarms
- An installed app too old for a plugin hides what needs it

## Tasks

- `TaskList`, the full app's list for one day. Empty sections are hidden
  - For this day: open, planned on the shown day or in the 6 days before it ("from Mon" when carried over)
  - Anytime: open, no planned day, or one more than 6 days back
  - Later: open, planned after the shown day
  - Done this day: `done_date` is the shown day. A task done on another day isn't listed
- Carrying over is display only: nothing rewrites `planned_date`
- A todo's description and location are edited in `TaskDetailsFields`, in the phone's todo dialog and the full app's details dialog
- A location opens the https link written in it, else a Google Maps search (`mapsUrl.ts`)

## Habits

- A tick marks the shown day, and counts toward the Monday-to-Sunday week of that day
- A habit's optional minimum shows under its name. Doing the minimum is a normal tick
- "Block time" only links out: nothing on the calendar comes back

## Mood

- Only in the full app: `MoodPicker`, above an entry's text and under `StartDay`'s date
- A tap shows at once, and writes to one day are sent in order
  - The latest tap fails: the day goes back to what was last saved
  - An earlier tap fails: ignored
- Colours are `--color-mood-1..5` in ui-common's palette, lighter for each level in both themes

## Screens

- Full app, wide window: sidebar plus the routed page; the entry splits body and panels
- Full app, narrow window: the entry list is its own screen, every other route is reached from it; the body becomes an "Entry" tab
- Phone screens keep 44px touch targets at any window width
- PWA: precaches the app shell only, never `/api/*`, never the speech files

## Dependencies

- `@journal/common` -- the encryption contract
- `@journal/ui-common` -- shared components, composables, SCSS tokens
- `@journal/server` -- types only, for the typed API client

## Integration

- `packages/server` -- serves the built client and its `/api`
- `packages/android` -- loads `/journal`, and asks the page what Back does
