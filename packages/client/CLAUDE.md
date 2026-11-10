# packages/client -- Vite 8 + Vue 3.5, installable PWA

Composition API, `<script setup lang="ts">`, vue-router 5. Talks to `packages/server` via `hc<AppType>`, wrapped by `src/api.ts`.

## Layout

- `src/api.ts` -- only file touching `hc`/`InferRequestType`/`InferResponseType`
  - Encrypts every free-text field on write and decrypts on read: everything past `api` handles plaintext
  - Any 401 outside `/api/auth/*` sends the user to `/login`
- `src/keyStore.ts` -- the non-extractable DEK in IndexedDB; `composables/useAuth.ts` -- setup, login, lock
- `src/export.ts` -- markdown export built from decrypted data (the server can't read it)
- `src/router.ts` -- guard: not set up -> `/setup`, not signed in or no DEK on this device -> `/login`
- `components/` -- one component per file; `composables/` -- one `use*` per feature (`useEntries`, `useTasks`, `useBucketList`, `useRecordings`)

## Screens

- Desktop: `AppSidebar` (entry list, new entry, export, lock) + routed page; `EntryDetail` splits 50/50, `EntryBodyEditor` left, panel tabs right (questions, task, bucket list); voice notes sit under the body and under each prompt answer
- Phone (below 700px, `useIsPhone` + the `phone` SCSS mixin from ui-common): `/` is the list alone, every other route shows `BackBar`; `EntryDetail` puts the body in an "Entry" tab next to the panels
- One component tree for both; layout differs by CSS, markup only where it must
- PWA: `vite-plugin-pwa` precaches the app shell only, never `/api/*`; icons regenerate with `yarn workspace @journal/client generate-icons`
