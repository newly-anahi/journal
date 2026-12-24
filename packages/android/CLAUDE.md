# packages/android -- Capacitor Android shell

A WebView that loads the live server's phone mode (`/journal`) through `server.url`. No bundled client, no TypeScript to run: the workspace is config, a generated native project and one native plugin.

## Where things live

- `capacitor.config.ts` -- app id and name, `server.url` read from `JOURNAL_URL` at sync time (sync fails if unset)
- `www/index.html` -- shown when the page never loaded (`server.errorPath`)
  - The Capacitor bridge is not reliably there: its buttons are plain `journal-shell://` links
- `assets/` -- icon sources copied from `packages/client/public/icon.svg`; `yarn workspace @journal/android icons` regenerates the launcher icons
- `android/` -- the Capacitor-generated Android Studio project, committed
  - Gitignored inside it: build outputs, `local.properties`, and the synced `capacitor.config.json` (holds the real URL) and `assets/public`
  - `AndroidManifest.xml` -- adds the microphone permissions
  - `AndroidManifest.xml` also lists Tailscale in `<queries>`: without it Android 11+ silently drops the broadcast and hides the launch intent
  - `MainActivity.java` -- adds the back-button handler (Capacitor core has none), registers `JournalShellPlugin`
  - `JournalShellPlugin.java` -- switches Tailscale on and opens it, saves files
  - Excluded from prettier and eslint

## Flow

1. `JOURNAL_URL=... yarn workspace @journal/android sync` copies the config into `android/app/src/main/assets`
2. `yarn workspace @journal/android open` opens the project in Android Studio
3. The owner builds and installs the APK from Android Studio
4. On launch the WebView loads `server.url`; same origin as the server, so cookie, WebCrypto and IndexedDB key work as in a browser

## Tailscale

- Connect: Tailscale's `AutomationActivity`, falling back to a broadcast to `IPNReceiver` (older versions)
- Open: its launch intent, or its Play Store page when not installed
- The web app calls `connectTailscale` / `openTailscale` through `packages/client/src/shell.ts`
- The error page's links, handled in `shouldOverrideLoad`
  - `connect-tailscale`: connect, poll `/api/health` for about 30s, then load the journal either way
  - `open-tailscale`: open Tailscale
  - `retry`: load the journal

## Saving files

- The WebView ignores a download link, so the web app sends the bytes to `saveFile` (base64)
- `saveFile` opens Android's "Save as" screen and writes to the chosen document
- The bytes stay in memory: never app storage or cache
  - `saveFile` removes them from the call before "Save as", since Capacitor puts the call's data in saved instance state
  - App killed behind "Save as": the empty document is deleted and a toast says to try again

## Dependencies

- `@capacitor/core`, `@capacitor/android` -- the native runtime and bridge
- `@capacitor/cli` -- `cap sync`
- `@capacitor/assets` -- launcher icon generation

## Integration

- `packages/client` -- the app this shell loads at `/journal`; client changes reach the phone on reload, only shell changes need a new APK
