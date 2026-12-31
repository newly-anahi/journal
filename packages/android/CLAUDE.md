# packages/android -- Capacitor Android shell

A WebView that loads the live server's web app (`/journal`) through `server.url`. No bundled client, no TypeScript to run: the workspace is config, a generated native project, five small native plugins of our own, the home screen widgets and Capacitor's local notifications.

## Where things live

- `capacitor.config.ts` -- app id and name, `server.url` read from `JOURNAL_URL` at sync time (sync fails if unset)
  - Logging is off: a debug build would log every plugin call's data, decrypted audio included
- `www/index.html` -- the error page (`server.errorPath`), shown when the journal's page fails to load or the server answers it with an error
  - It has no Capacitor bridge: its buttons are plain `journal-shell://` links
- `assets/` -- icon sources, copies of the originals in `packages/design/app-icon/`; `yarn workspace @journal/android icons` regenerates the launcher icons
- `android/` -- the Capacitor-generated Android Studio project, committed
  - Gitignored inside it: build outputs, `local.properties`, and the synced `capacitor.config.json` (holds the real URL) and `assets/public`
  - `AndroidManifest.xml` -- adds the microphone permissions, `READ_CALENDAR` and `RECEIVE_BOOT_COMPLETED`, declares the widgets, and keeps the app's data out of backups and transfers to a new phone
    - Lists Tailscale in `<queries>`: without it Android 11+ silently drops the broadcast and hides the launch intent
  - `MainActivity.java` -- the Back button (Capacitor core has no handling), the system bars' icons, and registering our plugins
  - `JournalShellPlugin.java` -- what the page asks of the phone: Tailscale, saving a file, the screen kept on while recording, bar icons that match the page's theme
  - `NotificationSettingsPlugin.java` -- opens Android's notification settings for the app
  - `CalendarEventsPlugin.java` -- hands the phone's calendars to the page
  - `WidgetsPlugin.java` -- takes the page's copy for the widgets, and passes on their taps
  - `OpenEventPlugin.java` -- opens an event in the phone's calendar app
    - Like the three above, a plugin of its own: the page can tell which plugins an installed app has, not which methods
  - `CalendarStore.java` -- the one reader of the phone's calendars, for the plugin and the widgets
  - `widgets/` -- the four widgets: combined, to do, habits, calendar
    - What they say, when, and how much of it fits is in `Content`, `Agenda`, `Step` and `Fit`, with no Android in them
  - `res/drawable/ic_stat_journal.xml` -- the notification's status bar icon, set as `smallIcon` in the config
  - Excluded from prettier and eslint

## Flow

1. `JOURNAL_URL=... yarn workspace @journal/android sync` copies the config into `android/app/src/main/assets`
2. `yarn workspace @journal/android open` opens the project in Android Studio
3. The owner builds and installs the APK from Android Studio
4. On launch the WebView loads `server.url`; same origin as the server, so cookie, WebCrypto and IndexedDB key work as in a browser

## Back

- The page is asked first (`window.journalBack`). It has nothing to go back from: the app goes to the background
- Never the WebView's history: loading a page from before a reload drops unsaved text
- Never closed: text the server doesn't have yet lives in the page

## System bars

- The page's theme sets the bar icons, light or dark
- Every page load starts from the phone's theme, which the error page follows
- Only on Android 15 and later, where the page draws behind the bars

## Tailscale

- Connect: Tailscale's `AutomationActivity`, falling back to a broadcast to `IPNReceiver` (older versions)
- Open: its launch intent, or its Play Store page when not installed
- The error page's links, handled in `shouldOverrideLoad`
  - `connect-tailscale`: connect, poll `/api/health` for about 30s, then load the journal either way
  - `open-tailscale`: open Tailscale
  - `retry`: stop the poll, load the journal

## Saving files

- The WebView ignores a download link, so the web app sends the bytes to `saveFile` (base64)
- `saveFile` opens Android's "Save as" screen and writes to the chosen document
- The bytes stay in memory: never app storage or cache
  - `saveFile` removes them from the call before "Save as", since Capacitor puts the call's data in saved instance state
  - App killed behind "Save as": the empty document is deleted and a toast says to try again

## Reading the calendar

- Events come from Android's own calendar store, where Google's sync puts them. Nothing is written to it
  - Every calendar shown on the phone, not only Google's
- Android asks for `READ_CALENDAR` only when the user taps "Allow"
- An all-day event is handed over as dates, never a time, its end the day after its last
- A failed read rejects, never an empty or short list

## Opening an event

- `OpenEvent` opens one event in the phone's calendar app, a repeating one on the day it's given
- Needs no permission: opening isn't writing
- No calendar app: the call rejects with a message

## Widgets

- Drawn from the page's copy and a live read of the phone's calendars
  - The copy is a plain file in the app's own storage. Lock and a lost session remove it: the widgets then say "Locked", and read no calendar
  - Its form is shared with the client's `widgetCopy.ts`. A new page has to write what an app installed earlier can read
- Every draw runs on one thread of its own, so a plugin call, Lock's too, never waits for the calendar
- Drawn again on a new copy, a resize, a reboot, an app update, a changed clock, time zone or language, and by one alarm
  - The alarm is set for the next start or end of an event, or midnight, half an hour away at most
  - It's inexact and doesn't wake the phone, so a draw can be late. Until it comes, a widget can show yesterday's as if it were today's
    - Only the calendar's first heading has a date to tell by, and it has none in one row or one column
- A smaller widget drops details, not only rows: `Step` picks by its size, down to one fact in one column. The combined one in one row is its buttons alone
  - A time stands beside its name where that fits. Else an event's goes under it, and a todo's is left out
  - A habit's time never shows, though the copy has it: the owner finds it noisy
  - The calendar's days after tomorrow are extras: shown while there's room, never counted in "and N more", and none past the copy's last day
- Rows differ in height, so `Fit` counts dp, not lines. Each kind of line has its height in `Fit` and in its layout: change them together
- Each item is a box of its own, so items stand apart, and todos and habits are told apart: a todo's is square, a habit's a lavender pill, an event's in its calendar color
- Light or dark as the phone is, whatever theme the app has
- What keeps the calendar from being whole is said, never "Nothing on": not allowed, not read, no Google calendar shown on the phone, or one not synced
  - So is a copy that lacks today or tomorrow

## Notifications

- The page schedules them through `@capacitor/local-notifications`
  - One with no todos and no active habit repeats weekly: the plugin sets the next week's alarm when one fires
  - One that lists todos or habits fires once, on its date: the page schedules up to 14 days ahead
  - A todo's time and each day of an event fire once, at the start or up to a day before: a repeating event is scheduled up to 14 days ahead too
- The plugin's manifest adds `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` and `SCHEDULE_EXACT_ALARM`
- The plugin sets alarms again after a reboot. A force stop drops them until the app is next opened
- Channel `reminders` ("Reminders"), high importance, so a notification pops up
  - Android keeps a channel's settings from its first creation: changing them in code needs a new channel id
- Exact only when the phone already allows exact alarms, otherwise it can be late
  - Android's setting for it opens only from "Allow exact time", in the journal's Lists and in a notification's, event's or todo's form
- What the plugin does to a notification showing in the shade
  - `schedule` clears the one with the same id
  - `cancel` leaves it there
- A notification posted under an id that is still showing makes no sound (`setOnlyAlertOnce`)

## Dependencies

- `@capacitor/core`, `@capacitor/android` -- the native runtime and bridge
- `@capacitor/cli` -- `cap sync`
- `@capacitor/local-notifications` -- listed here so `cap sync` builds its native part
- `@capacitor/assets` -- launcher icon generation

## Integration

- `packages/client` -- the app this shell loads at `/journal`, and the only caller of the plugins, through its `src/shell.ts`
  - Client changes reach the phone on reload, only shell changes need a new APK
