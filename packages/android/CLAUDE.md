# packages/android -- Capacitor Android shell

A WebView that loads the live server's phone mode (`/journal`) through `server.url`. No bundled client, no TypeScript to run: the workspace is config plus a generated native project.

## Where things live

- `capacitor.config.ts` -- app id and name, `server.url` read from `JOURNAL_URL` at sync time (sync fails if unset)
- `www/index.html` -- placeholder shown when the server is unreachable (`server.errorPath`)
- `assets/` -- icon sources copied from `packages/client/public/icon.svg`; `yarn workspace @journal/android icons` regenerates the launcher icons
- `android/` -- the Capacitor-generated Android Studio project, committed
  - Gitignored inside it: build outputs, `local.properties`, and the synced `capacitor.config.json` (holds the real URL) and `assets/public`
  - `AndroidManifest.xml` -- adds the microphone permissions
  - `MainActivity.java` -- adds the back-button handler (Capacitor core has none)
  - Excluded from prettier and eslint

## Flow

1. `JOURNAL_URL=... yarn workspace @journal/android sync` copies the config into `android/app/src/main/assets`
2. `yarn workspace @journal/android open` opens the project in Android Studio
3. The owner builds and installs the APK from Android Studio
4. On launch the WebView loads `server.url`; same origin as the server, so cookie, WebCrypto and IndexedDB key work as in a browser

## Dependencies

- `@capacitor/core`, `@capacitor/android` -- the native runtime and bridge
- `@capacitor/cli` -- `cap sync`
- `@capacitor/assets` -- launcher icon generation

## Integration

- `packages/client` -- the app this shell loads at `/journal`; client changes reach the phone on reload, only shell changes need a new APK
