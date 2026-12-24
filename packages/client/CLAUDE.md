# packages/client -- Vite 8 + Vue 3.5, installable PWA

Composition API, `<script setup lang="ts">`, vue-router 5. Talks to `packages/server` through `src/api.ts`.

## Where things live

- `src/api.ts` -- the only file that talks to the server
  - Encrypts free text on write, decrypts on read: everything past it handles plaintext
  - A 401 outside the auth routes sends the user to `/login`
- `src/keyStore.ts` -- the encryption key kept on this device
- `src/transcriber.ts`, `src/transcriber.worker.ts` -- speech to text on the device, see Transcribing
- `src/speechModel.ts` -- which model, shared with `scripts/fetch-model.ts`
- `src/shell.ts` -- the only file that talks to the Android shell and its plugins
- `src/connection.ts` -- whether the server is reachable, set by `api.ts`
- `src/router.ts` -- named routes and the guard (setup, login, status-load failure)
- `src/errors.ts` -- turns a caught value into a message
- `src/dates.ts` -- every date format the UI shows
- `src/reminders.ts` -- a reminder's shape, the stored list's validation and its notifications, unit-tested
- `src/weekReview.ts` -- the phone Calendar's query params, and what one week's review counts and lists, unit-tested
- `src/onThisDay.ts` -- the entries a month and whole years before a day, unit-tested
- `src/sort.ts` -- name sorting (the server can't order encrypted names)
- `src/calendarMonth.ts`, `src/entrySearch.ts` -- pure month-grid and search logic for the phone Calendar, unit-tested
- `src/export.ts` -- markdown export built from decrypted data
- `src/download.ts` -- saves a file: a browser download, or "Save as" in the Android app. Every saved file goes through it
- `src/blockTime.ts` -- opens a new weekly calendar event: Google Calendar in a new tab, or the calendar app in the Android app
- `src/quietReturn.ts` -- whether an open is a return, and its one step, unit-tested
- `src/habitWeek.ts` -- the Monday-to-Sunday week of a day and a habit's count in it, unit-tested
- `src/taskSections.ts` -- which tasks a day lists and in which section, unit-tested
- `src/mood.ts` -- the five mood levels (label, icon) and the parser of a decrypted value, unit-tested
- `src/drafts.ts` -- typed values the server doesn't have yet, one per key, saved once typing pauses, unit-tested
  - Saves of one key run one at a time, each with the newest value
  - `flushDrafts` saves them all without waiting for the pause
- `src/keyedQueue.ts` -- runs the writes sharing a key one at a time, used by `useTasks`, `useMoods` and `drafts.ts`, unit-tested
- `src/recordingFile.ts` -- a downloaded voice note's filename, unit-tested
- `composables/` -- one `use*` per feature: entries, tasks, habits, moods, week notes, bucket list, recordings, auth
  - `usePromptResponses` -- one entry's prompt responses and their actions, used by `PromptsPanel` and the phone Questions tab
  - `useDraft` -- one editor's hold on a draft, saved when the editor opens and when it closes
  - `useConnection` -- turns Tailscale on and checks for the server again
  - `useReminders` -- the reminder list and its schedule, see Reminders
  - `useQuietReturn` -- the quiet screen's stored days, see Coming back
  - `useAction` -- runs an action and keeps its failure in an `error` ref for an `Alert`
- `layouts/` -- `PhoneLayout`: date header, routed tab, bottom bar for the phone's `/journal` mode
- `components/` -- one component per file, a row component per list kind
  - `PromptAnswer` -- an answer box with its draft and autosave, inside `PromptResponseItem` (laptop, with delete) and `QuestionPager` (phone)
  - `ConnectionHelp` -- "Can't reach your journal" and its buttons
  - `QuietScreen` -- "Welcome back", in `PhoneLayout`, see Coming back
  - `TaskList` -- tasks for one day, with its own load and errors; `TaskDayDialog` picks a task's day
  - `HabitList` -- habits for one day, with its own load and errors; `HabitDialog` adds, edits and deletes one
  - `ReminderDialog` -- the reminder list, opened by the bell in `PhoneLayout`; `ReminderForm` takes its place to add, edit or delete one
  - `WeekReview` -- the phone Calendar's week, see Week; `WeekNoteBox` is its box
  - `DayCell` -- one day of the month grid and of the week row
  - `MoodPicker` -- the five faces for one day, with its own load and errors; inside `EntryBodyEditor` and `StartDay`
  - `GroupPicker` -- prompt groups as toggle chips, used by `StartDay` and the phone empty state
- `pages/` -- one per route

## Flow

1. The router guard loads auth status; a failed load shows a retry screen
2. A signed-in, unlocked app loads the entries list
3. `/` goes to today's day screen, and so do the sidebar's Today and date picker
   - A day with an entry opens it
   - A day without one shows `StartDay`: pick question groups (last choice remembered), then Start creates the entry and attaches the groups
4. An entry page shows the body editor and panel tabs (questions, tasks, bucket list)
5. Editors type into local drafts and autosave; the shared list updates only after a save succeeds
6. Panels stay mounted once opened, so a tab switch keeps state and recordings in progress

## Losing the server

- A `fetch` with no response marks the server unreachable, any response marks it reachable
- While unreachable
  - Boot (status failed to load): `ConnectionHelp` replaces the error and retry button, `App.vue` retries the status once reachable
  - Phone, mid-use: `ConnectionHelp` is a banner in `PhoneLayout`, which never reloads or navigates, so typed text stays
  - Checked again on "Try again", and when the page becomes visible
- Once reachable, every unsaved entry, answer, week note and task text is saved, its editor open or not
  - Drafts are in memory only: a page reload or Lock loses any the server doesn't have yet
- A voice note whose upload failed stays in its entry with "Try again" and a delete, in memory only like a draft
  - Never sent again by itself: the server may have saved it, and a repeat would make a second recording
- Entries, tasks, habits and the bucket list that failed to load keep their own "Try again"
- The Tailscale buttons show only inside the Android app

## Transcribing

- `transcribe(blob)` decodes the audio on the main thread, then starts a worker that runs Whisper
- A new worker per run, ended after it: the engine holds around 1 GB
- Nothing comes from outside: the model from `/models/`, the engine's two files from the build
  - The library keeps both in the Cache API (`transformers-cache`), so the download happens once
- `vite.config.ts` swaps the library's WebGPU engine for the plain WASM one
- The worker chunk, the engine and the model are never precached
- `useRecordings`: one run at a time for the whole app; leaving the entry, deleting the note or "Cancel" aborts and saves nothing
  - A save already sent still lands
  - On the phone, the Todos, Bucket list and Calendar tabs leave the entry
- Whisper can hear a word in silence ("you"), so a silent note may get a text rather than "No speech found"

## Reminders

- Notifications the phone schedules itself, so they fire with the server unreachable
- A reminder is a time, a text (the notification's title), ISO weekdays and on/off
- `useReminders` keeps the list as one JSON value in `localStorage`: per phone, the server never knows
  - An unreadable value falls back to the default list, "Time to journal" at 23:00, off
  - A change makes the phone's schedule match the list, one at a time, so the last change wins
  - Notifications denied: every reminder goes back off
- One weekly notification per reminder and day, so yesterday's, still showing, doesn't silence today's
- Scheduling an id clears it from the shade: `shell.ts` skips one that is showing and unchanged
- Exact alarms not allowed: the dialog says they can be late and opens Android's setting on a tap
  - Checked again on return to the app, and scheduled again if it changed
- `main.ts`, in the shell only, on every page load: schedules again (a force stop drops alarms) and makes a tap open today
- An APK without the notifications plugin hides the bell (`reminderAvailable`)

## Phone journal mode (`/journal`)

- The journal-only screens the Android app loads; the full app at `/` is unchanged
- Routes (all `meta.phone`, rendered in `PhoneLayout` instead of the sidebar layout)
  - `/journal` -> today's Journal tab
  - `/journal/:date/entry`, `questions/:index?`, `todos`, `bucket`: children of `PhoneDayPage`
  - `/journal/calendar`: not day-scoped
- `PhoneDayPage`: `StartDay` gates only the tabs whose route has `meta.needsEntry` (Journal, Questions); a day with no entry shows it there, otherwise `PhoneDayEntry` (keyed by entry id) provides the recordings once for every tab
- Journal tab: `EntryBodyEditor` with `body-only` (name, date, export, delete stay on the laptop)
  - Above it, only when there is a match: "On this day" links, one line that scrolls sideways (`onThisDay.ts`)
  - A month ago, and the same month and day in earlier years; the exact day only, so March 31 has no month ago
- Questions tab: `PhoneQuestionsPage` reads the day's responses from `PhoneDayEntry` (`usePromptResponses`, provided once per entry like the recordings)
  - Responses present: `QuestionPager`, a native scroll-snap row, one slide per prompt (prompt text, `PromptAnswer`, that prompt's `VoiceNotes`)
    - `:index` is 1-based in the URL; `questionPager.ts` maps it to a clamped 0-based slide. A settled scroll replaces the route, a route change scrolls without animation
    - Each slide scrolls on its own, so the keyboard (`interactive-widget=resizes-content`) shrinks the layout and the answer box stays reachable
    - The dots mark answered prompts and follow the saved answer, so they lag typing by the autosave delay
  - No responses: "Add questions" opens a `GroupPicker` and attaches the chosen groups to the entry
- Todos and Bucket list render on any day, entry or not: they link to a day by date only, and `PhoneDayPage` renders them without `PhoneDayEntry`
  - Todos (`PhoneTodosPage`): `HabitList` on top, then `TaskList`
  - Bucket list (`PhoneBucketPage`): reuses `useBucketList` and `BucketListItem`. Done this day = a completion on the route date; every other item is open, with "Done N times before" counting the completions on other days. No tags on the phone
  - Writes other than typed text go through `useAction().attemptOnce(key, ...)`, which ignores a second tap with the same key while the first saves (a double tick would log two completions)
  - Touch targets: ui-common's `r.phone` mixin also matches inside `.phone-layout`, so the 44px sizes apply at any window width
- Calendar (`PhoneCalendarPage`, `/journal/calendar`): a Calendar / List / Week toggle (three `TagChip`s), over the same `useEntries` list
  - The view is the route query `?view=` (missing = calendar); a toggle replaces the route
  - Calendar: `CalendarMonth`, a luxon month grid from `calendarMonth.ts`, weeks start Monday (ISO), 4-6 rows, 44px `DayCell`s
    - Dot = a day with an entry; outline = today; filled = the day the header last showed (`useShownDate`, written by `PhoneLayout`); days of the neighbouring months are muted but tappable
    - Tint = that day's mood; the filled day shows it as a small bar; neighbouring months' days are not tinted
    - A legend shows under the grid when the month has a mood; a failed mood load leaves the grid untinted
    - The month is the route query `?month=YYYY-MM` (invalid or missing = this month); prev/next/Today push a new query, so back and reload keep it
    - A tapped day opens `phone-entry`, which shows `StartDay` when the day has no entry
  - List: `EntrySearchList`, newest day first (the list's own order): day, the name when it isn't the default date, the body's first line
    - Search: `entrySearch.ts` filters decrypted names and bodies, case- and accent-insensitive. Prompt answers aren't loaded globally, so they aren't searched (a hint says so)
  - Week: see Week
- Signed out on a phone route: login gets `?redirect=` and returns there; Lock passes the current path the same way

## Coming back

- Phone mode only. A return is an open 3 or more calendar days after the last one; the first ever isn't
- An open is `PhoneLayout` mounting, or the page becoming visible while it is mounted
- `localStorage` `quiet-return` holds three days, per phone: last opened, quiet screen on, step done
- `QuietScreen` covers the layout until "Show everything" or "Write", or the next day's open
  - The layout is hidden with `v-show`, never unmounted: an add box may hold text that failed to save
  - `ConnectionHelp` still shows; an open dialog is hidden by CSS
- The step: the first habit with a minimum not ticked today, else one line in today's entry
  - "Done" shows the done state for the rest of the day, without offering another habit
- No counts, dates, streaks or missed days on this screen

## Tasks

- `TaskList` sits under `HabitList` on `PhoneTodosPage` and the laptop's `TasksPanel`
- Sections, empty ones hidden
  - For this day: open, planned on the shown day or in the 6 days before it ("from Mon" when carried over)
  - Anytime: open, no planned day, or one more than 6 days back
  - Later: open, planned after the shown day
  - Done this day: `done_date` is the shown day. A task done on another day shows on neither list
- Carrying over is display only: nothing rewrites `planned_date`
- Writes to one task
  - `useTasks` sends them in order, so a late response can't put old fields back
  - `TaskItem` keeps edited text as a draft from blur until the server has it, its error under its own row
  - `TaskList` keys `attemptOnce` by the whole write: a repeated tap is ignored, a different change to the task isn't
  - `TaskDayDialog` has its own `useAction`, so its error shows in the dialog and leaves the list's error up

## Habits

- `HabitList` sits at the top of `PhoneTodosPage` and of the laptop's `TasksPanel`; a tick marks that screen's day
- A tick shows once the server saved it
- A habit's optional minimum shows under its name. Doing the minimum is a normal tick
- The count and the seven dots cover the Monday-to-Sunday week of that day
- "Block time" only links out: nothing on the calendar comes back

## Week

- `WeekReview`, the phone Calendar's Week view: `?view=week&week=YYYY-MM-DD`, the week's Monday
  - Invalid, missing or future `week` = the week of the shown date, this week at the latest
- Days (a tap opens one), how many are written (have an entry), habits, tasks done, last week's note, the box
  - The current week lists every habit, a past week only those ticked in it
- Each source that fails to load shows its own "Try again"
- `useWeekNotes` loads every note once; the box is disabled until then

## Mood

- `MoodPicker` sits above the text in `EntryBodyEditor` (laptop and the phone's Journal tab) and under `StartDay`'s date
- `useMoods` loads every mood once, when first needed; a failed load retries on the next call
- A tap shows at once, and writes to one day are sent in order
  - The latest tap fails: the day goes back to what was last saved
  - An earlier tap fails: ignored
- Colours are `--color-mood-1..5` in ui-common's palette, lighter for each level in both themes

## Screens

- Desktop: sidebar plus the routed page; the entry splits body and panels
- Start a day: a day without an entry shows its date and the prompt groups as toggle chips; more groups can be added later from the entry's Prompts tab
- Phone: the entry list is its own screen, every other route is reached from it; the body becomes an "Entry" tab
- PWA: precaches the app shell only, never `/api/*`, never the speech files

## Dependencies

- `@journal/common` -- the encryption contract
- `@journal/ui-common` -- shared components, composables, SCSS tokens
- `@journal/server` -- types only, for the typed API client

## Integration

- `packages/server` -- serves the built client and its `/api`
