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
  - Entries, tasks, habits, moods, week notes, lessons, the bucket list and the phone's question sets are each one list, shared by every screen
  - An entry's answers and voice notes load with that entry
- `layouts/` -- `PhoneLayout`, the frame around every phone screen
- `components/`, `pages/` -- a name starting with `Phone` is only for the phone's screens
- `icons/` -- the journal's own drawings, like the rose, shown by `RoseIcon`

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

- Four tabs: Today, Week, Lists, Past
  - Settings, a question set and a question open over them, with a Back of their own
- A day is one screen: its name, to do, habits, bucket list, questions, a lesson, diary, then links to the same day a month and years ago, where something was written
  - A past day leaves out to do, habits or bucket list when it has none
  - Its first line, name, answer, voice note or favorite mark creates the entry, so looking at a day stores nothing
  - Today fills up to five todos with other open ones, and hides a habit whose week was done before today
    - A repeating todo planned for a later day isn't one of them until that day
  - It shows the question sets picked for its weekday and those with an answer on it. "Another set" opens any other
    - A set's first answer copies its questions onto the day, so later edits to the set don't reach it
  - Its lesson is worked out from the date, not stored: the one shown longest ago, so all of them come before any repeats
  - Any day up to today can be a favorite, marked in its top bar
  - The phone neither moves nor deletes a day
- Week: last week's note, the habits day by day, the todos done each day, a note for next week, and this week the seven days ahead
  - A past week, and each day of it, lists the habits it asked for or saw done: a new habit didn't fail in old weeks
- Lists: todos, habits, question sets, the bucket list and lessons, each added and edited here. A tick counts for today
- Past: a month grid, then every favorite, and a search over names, diary, answers and voice texts
  - A long press on a day in the grid marks it a favorite, or unmarks it
- Settings: notifications, theme, export, Lock
- Exports are markdown files, made on the device: a day or a week from the bottom of its screen, every day from Settings
  - All each day holds, like its todos, habits, mood and voice texts
  - What's typed and recorded is saved first. Something that won't save: no file
- Android's Back closes what is open on top, then steps back toward today
  - A list or a day opened from a day, Week or Past goes back there, scrolled as it was left
  - From today it sends the app to the background, never closes it: unsaved text lives in the page
- Each return to the app loads the lists again and renews the session. On a new date, after half an hour away, it opens today, once no dialog is open
- Signed out: login leads back to the phone's screens

### What a phone screen is made of

- `PhoneScreen`, which scrolls and keeps its place, around ui-common's generic parts
  - A list: `Section` (heading, link, card), `ListRow`, `AddRow` ("Add a todo")
  - A form: `FormDialog`, `Field`, `GrowingText`, `Choice`, `WeekdayPicker`, `Switch`
  - A pick from a longer list: `PickDialog`. A yes or no: `Confirm` around a button, else `AskDialog`
- `PhoneList` frames each list in Lists, `PhoneDaySection` a day's part: both say what didn't load
- A new screen uses them, never a row, card or dialog of its own
- Rose means it can be tapped. A picture that only says something is violet (`--color-flower`)

## Saving

- A draft is anything the server doesn't have yet: text typed outside a form dialog, and on the phone also ticks, favorite marks and a set's weekdays
  - Saved once typing pauses, and when the page is hidden
  - Kept until the save works, its editor open or not. One that failed goes out again once the server is reachable
  - In memory only: a page reload loses it
- A form dialog, like a habit's or the phone's for a todo, sends nothing until Save
  - A failed save leaves it open with what was typed. Closing it asks before dropping any change
  - Anything new from the phone carries its own id, so saving again after a lost reply adds no second one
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
- What failed to load has its own "Try again": every part of a phone screen but a day's lesson, which is left out, and the full app's entries, tasks, habits and moods
- The Tailscale buttons show only inside the Android app

## Transcribing

- `transcribe(blob)` decodes the audio on the main thread, then starts a worker that runs Whisper
- A new worker per run, ended after it: the engine holds around 1 GB
- Nothing comes from outside: the model from `/models/`, the engine's two files from the build
  - The library keeps both in the Cache API (`transformers-cache`), so the download happens once
- `vite.config.ts` swaps the library's WebGPU engine for the plain WASM one
- One run at a time for the whole app; leaving the entry or the phone's day, deleting the note or "Cancel" aborts and saves nothing
  - A save already sent still lands
- Whisper can hear a word in silence ("you"), so a silent note may get a text rather than "No speech found"

## Notifications

- The phone schedules them itself, so they fire with the server unreachable
- The list of them is per phone, in `localStorage`: the server never knows
- One kind: a name, a time, weekdays, on/off, and optionally minutes, the day's todos and habits
  - Made in Settings. Which habits it holds is picked only in each habit's own dialog
  - One with minutes can be added to the calendar, as a weekly event of that length
- One with no todos or habits repeats weekly, for good, and says its name alone
  - One weekly notification per weekday, so yesterday's, still showing, doesn't silence today's
- One that lists todos or habits is scheduled 14 days ahead, a notification per day, since what it says changes
  - With nothing left to list it still fires, its name alone
  - As this phone last knew them: a todo added elsewhere shows after the app is next opened
  - Lock and a lost session take these off the phone: the names are for whoever is unlocked
- Scheduling an id clears it from the shade: `shell.ts` skips one still showing and already scheduled the same way
- Android refuses notifications: the list is kept, nothing is scheduled, and Settings says so
- A tap on one opens today, unless a dialog is open
- Every page load schedules them again: a force stop drops alarms
- An installed app too old for a plugin hides what needs it

## Tasks

- `TaskList`, the full app's list for one day. Empty sections are hidden
  - For this day: open, planned on the shown day or in the 6 days before it ("from Mon" when carried over)
  - Anytime: open, no planned day, or one more than 6 days back
  - Later: open, planned after the shown day
  - Done this day: `done_date` is the shown day. A task done on another day isn't listed
- Carrying over is display only: nothing rewrites `planned_date`
- The phone adds and edits a whole todo in one dialog. The full app edits its text in the row, its description and location in a details dialog
  - Only the phone shows a todo's checklist, and a bucket list item's description and location
- A todo can repeat, set only in the phone's dialog. Ticking it, in the full app too, has the server make the next one
  - The tick sends the next one's checklist, unticked: the server can't untick ciphertext
  - After that tick, or any untick, the list is loaded again: the next one appears or goes
- A location opens the https link written in it, else a Google Maps search (`mapsUrl.ts`)

## Habits

- A tick marks the shown day, and counts toward the Sunday-to-Saturday week of that day
  - `weekOf` gives that week, not luxon's `startOf("week")`: that starts on Monday
- The server keeps which habits each week asked for and how often. Loading the habits opens the current week there first
  - A phone clock in another week is refused, and the habits load anyway
- A stopped habit keeps its history. New weeks don't ask for it, nor does this one unless its number was reached. Deleting a habit deletes its history
- A habit's optional minimum shows under its name. Doing the minimum is a normal tick
- "Block time", only in the full app, links out to the calendar: nothing there comes back

## Mood

- Only in the full app: `MoodPicker`, above an entry's text and under `StartDay`'s date
- A tap shows at once, and writes to one day are sent in order
  - The latest tap fails: the day goes back to what was last saved
  - An earlier tap fails: ignored

## Screens

- Full app, wide window: sidebar plus the routed page; the entry splits body and panels
- Full app, narrow window: the entry list is its own screen, every other route is reached from it; the body becomes an "Entry" tab
- On a phone screen, what can be tapped is at least 44px tall at any window width
- PWA: precaches the app shell only, never `/api/*`, never the speech files

## Dependencies

- `@journal/common` -- the encryption contract
- `@journal/ui-common` -- shared components, composables, SCSS tokens
- `@journal/server` -- types only, for the typed API client

## Integration

- `packages/server` -- serves the built client and its `/api`
- `packages/android` -- loads `/journal`, and asks the page what Back does
