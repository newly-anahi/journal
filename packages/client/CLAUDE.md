# packages/client -- Vite 8 + Vue 3.5, installable PWA

Composition API, `<script setup lang="ts">`, vue-router 5. Talks to `packages/server` through `src/api.ts`.

## Where things live

- `src/api.ts` -- the only file that talks to the server
  - Encrypts free text on write, decrypts on read: everything past it handles plaintext
  - A 401 outside the auth routes sends the user to `/login`
- `src/keyStore.ts` -- the encryption key kept on this device
- `src/router.ts` -- named routes and the guard (setup, login, status-load failure)
- `src/errors.ts` -- turns a caught value into a message
- `src/dates.ts` -- every date format the UI shows
- `src/sort.ts` -- name sorting (the server can't order encrypted names)
- `src/export.ts` -- markdown export built from decrypted data
- `composables/` -- one `use*` per feature: entries, tasks, bucket list, recordings, auth
  - `useAutosave` -- debounced, one-at-a-time saving of a draft
  - `useAction` -- runs an action and keeps its failure in an `error` ref for an `Alert`
- `layouts/` -- `PhoneLayout`: date header, routed tab, bottom bar for the phone's `/journal` mode
- `components/` -- one component per file, a row component per list kind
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

## Phone journal mode (`/journal`)

- The journal-only screens the Android app loads; the full app at `/` is unchanged
- Routes (all `meta.phone`, rendered in `PhoneLayout` instead of the sidebar layout)
  - `/journal` -> today's Journal tab
  - `/journal/:date/entry`, `questions/:index?`, `todos`, `bucket`: children of `PhoneDayPage`
  - `/journal/calendar`: not day-scoped
- `PhoneDayPage`: a day with no entry shows `StartDay` on any tab; otherwise `PhoneDayEntry` (keyed by entry id) provides the recordings once for every tab
- Journal tab: `EntryBodyEditor` with `body-only` (name, date, export, delete stay on the laptop)
- Questions, Todos, Bucket list, Calendar are placeholders until their branches land
- Signed out on a phone route: login gets `?redirect=` and returns there; Lock passes the current path the same way

## Screens

- Desktop: sidebar plus the routed page; the entry splits body and panels
- Start a day: a day without an entry shows its date and the prompt groups as toggle chips; more groups can be added later from the entry's Prompts tab
- Phone: the entry list is its own screen, every other route is reached from it; the body becomes an "Entry" tab
- PWA: precaches the app shell only, never `/api/*`

## Dependencies

- `@journal/common` -- the encryption contract
- `@journal/ui-common` -- shared components, composables, SCSS tokens
- `@journal/server` -- types only, for the typed API client

## Integration

- `packages/server` -- serves the built client and its `/api`
