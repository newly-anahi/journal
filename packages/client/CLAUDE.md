# packages/client -- Vite 8 + Vue 3.5, installable PWA

The journal's web app. One set of screens, made for a phone and the same at any window width. They live under `/journal`, which the Android app loads.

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
  - Entries, tasks, habits, notifications, events, notes, week notes, lessons, the bucket list and the question sets are each one list, shared by every screen
  - An entry's lists of answers, voice notes and photos are kept in memory, and so are a note's voice notes. A day or note already loaded shows at once
    - They're asked for again behind it. That failing says nothing
    - While no request is out, those of the 3 days on each side of the one shown are loaded ahead, and the photos themselves of 1. None of a day to come
      - A day's page standing beside fetches no photo itself until it arrives, so none slows the one shown
    - Lock and a lost session drop them, and refuse a reply still on its way
- `layouts/` -- `PhoneLayout`, the frame around every screen but login and setup
- `components/`, `pages/` -- the `Phone` many names start with is a leftover: it sets nothing apart
- `icons/` -- the journal's own drawings, like the rose, shown by `RoseIcon`. Copies: the originals are in `packages/design/icons/`

## Flow

1. The router guard loads auth status; a failed load shows a retry screen
2. An unlocked app loads the entries list, and sends the voice notes and photos this device still holds. Every other shared list loads behind the first screen
3. `/`, `/journal` and any unknown address open today
4. A text box types into a local draft that autosaves; the shared list updates only after a save succeeds

## Screens

- Four tabs: Today, Week, Calendar, Lists
  - Settings, a question set, a note and a question open over them, with a Back of their own
- A sideways swipe goes to the day, week or list beside, the lists in their row's order. The one beside comes in whole with the finger
  - A new swipe never waits for the last one's slide
  - A day's and a week's arrows go there too, and show only for a mouse
  - Never from a text box being typed in, nor with a dialog open
  - What a finger drags sideways on those screens, like a voice note's player, opts out with `data-own-swipe`
  - What leaving would stop holds every swipe with `data-busy`: a voice note being recorded or turned into text
  - The pages beside are made ahead and stand out of sight. So what a day, a week or a list does outside its own page (the header, a load, a sound, a kept place) asks `useArrived` first
- A day, one to come and Week show none of their parts until every one is in or failed, then all at once
- A day, a week and a list each open where they were left, however they're reached. Any other screen does only on Back
  - A tap on a tab, a new date and Lock forget every place. They're kept in memory only
- A day is one screen: its name, to do, habits, bucket list, questions, a lesson, the diary with its voice notes and photos, then links to the same day a month and years ago, where something was written
  - A past day leaves out to do or habits when it has none
  - The bucket list shows only once something was ticked off it that day, today too. Ticking and adding happen in Lists
  - Its first line, name, answer, voice note, photo or favorite mark creates the entry, so looking at a day stores nothing
  - Today fills up to five todos with other open ones, and hides a habit whose week was done before today
    - A repeating todo planned for a later day isn't one of them until that day
    - Held ones take their room first, and keep it until the screen is left, even once let go
  - Today's habits come in up to three cards under one heading: those that can't be skipped today without missing the week's number, the rest, and those for later today
    - One whose number is already out of reach stays in the first
    - For later: its first notification today, a silent one too, is still to come, even if it can't be skipped. By time, which its row says
      - Worked out only when Today opens, the app comes back or a tapped notification or widget leads to the habits, so no row moves under a finger
    - Today's own tick isn't counted, so ticking never moves a row
  - On today, a long press on an open todo or habit holds it: its row is highlighted in its place. Several can be held
    - Ends on a tick for today, on any screen, a second long press, or midnight. A tick on a past day's screen leaves it
    - Kept on the device as the day and ids, never sent or exported
  - It shows the question sets picked for its weekday and those with an answer on it. "Another set" opens any other
    - A set's first answer copies its questions onto the day, so later edits to the set don't reach it
      - Except a question added to the set: today gets it too
  - Its lesson is worked out from the date, not stored: the one shown longest ago, so all of them come before any repeats
  - An open photo fills the screen, and swipes to the day's others
    - Two fingers or a double tap zoom it, and it stays zoomed once they lift. One finger then drags it, and swipes to no other until it's whole again
      - Except a hard swipe that starts with the photo already at that edge
    - Whole, it stands between its title and its buttons. Zoomed, both go, and it has the entire screen
  - Any day up to today can be a favorite, marked in its top bar
  - Nothing moves or deletes a day
  - On today, one line under the name for the next thing with a time in the calendar that starts before midnight and isn't done. It opens the calendar
    - The day waits at most a second for it. After that it says "Loading calendar..." until the answer is in
    - Any of it failed to load: the line says so. Events Android doesn't allow are left out without a word
    - Once there it stays, and says "Nothing more today" when nothing is left. Not there as Today opens, it comes in later only to say the calendar didn't load
      - Back after half an hour, it's decided again
- A day to come is a screen of its own: its todos alone, and a button to that day in the calendar
  - A tick there is dated today
  - It turns into the day's screen when the day arrives
- Week: last week's note, the habits day by day, the seven days with their todos, and the week's own note for the next one
  - A day gone has its done todos, today those and its open planned ones, a day to come its planned ones
  - A week to come has only last week's note and its days
  - A past week, and each day of it, lists the habits it asked for or saw done: a new habit didn't fail in old weeks
- Lists: todos, habits with the notifications under them, question sets, the bucket list, notes and lessons, each added and edited here. A tick counts for today
  - Five places in one row, which stands still over what swipes and scrolls. Notes and lessons, still two lists, share one, with a switch on top
    - The tab opens the list used last, kept on the device
  - A note is one text, its first line its name. Its screen has a box for the name, up to the first line break, and one for the rest, both saved as they're typed. Its voice notes are under them
    - Saved blank, it's deleted, unless it has a voice note: the server decides
    - Its bin deletes it with its voice notes. A delete is a draft too, kept until it works
    - What another device added to its text since stays, either way
    - Those typed but not saved yet are on top of the list, and emptied ones aren't in it. One with only a voice note is, as "Voice note"
- Calendar: 1 day, 3 days or Month. The view used last is kept on the device
  - 1 and 3 days are columns of hours, a year each way: the events of the phone's calendars, Google's among them, the journal's own events, todos with a time, and notifications with an end
    - An event of the journal's is when one thing happens, timed or all day, always under its own name
      - Once, or every so many days, weeks (on picked weekdays), months or years
      - A todo is drawn itself, never an event pointing at it
      - A notification is drawn from today on
    - A tap on an empty hour, today or later, draws a box of one hour for something new
      - Dragged, it moves, to another day on the screen too. Its two handles size it. All in steps of 15 minutes
      - A finger on it moves nothing else, and a tap on another empty hour moves it there
      - A bar over the tabs says its day and times, and "Create" there opens the form with them. The bar's cross, or opening anything else, takes the box away
    - The form makes an event, a todo or a notification, picked on top of it. A tap on the opened all-day strip, today or later, opens it at once
      - What's typed goes along when the pick changes. What the other kind can't hold is kept for switching back
      - A tap on an event of the journal's, a todo or a notification opens its own form
      - A change to a repeating event is for all of them, days gone too. Deleting one asks: "Just this one", "This and later ones" or "All of them"
    - Nothing is ticked here: a done todo is only struck through
    - A box is as tall as it lasts, 15 minutes at the least, at every zoom. It shows whole lines of text only, none where not one fits
    - A swipe moves the days only when nearly level, within 30 degrees. Any other scrolls the hours
      - A touch stays the one or the other until the finger lifts
      - The columns follow the finger one to one. Let go slowly, they slide to the nearest day
      - Let go fast, they slide the way the finger was going, never back: a screen of days from where the swipe began, 3 or 1, or to the next day once past that
    - Two fingers zoom the hours, and the zoom is kept on the device
    - A day's all-day events are one thin line, in the first one's color, until it or the arrow beside it is tapped
    - What didn't load, or isn't allowed, is said above the columns: a day is never empty without a word
      - So is each Google calendar shown on the phone but not synced to it, by name
    - A tap on one of the phone's events opens it to read. "Open in calendar" there opens it in the phone's calendar app
      - An app installed earlier doesn't show that button
    - The same event in two of the phone's calendars, by title and times, is shown once
    - The phone's events stay in memory: never sent to the server, exported or stored on the device
    - Their text is someone else's: only ever shown as text, and of the addresses in it only `https` ones become links
  - Month: a month grid that goes on into months to come, then every favorite, and a search over names, diary, answers and voice texts
    - A day tapped in the grid opens 3 days from it. One past the columns' year opens its own screen, as a favorite or a search result does
    - The search finds notes too, by name, line or voice text, in a part of their own under the days
    - A long press on a day in the grid opens its own screen, a day to come too
- Settings: theme, export, Lock
- Exports are markdown files, made on the device from Settings: every day, or the day or week of a picked date
  - All each day holds, like its todos, habits, mood and voice texts. Its photos are only counted. The export of every day also holds the notes, their voice texts too, and lists the notifications and the journal's events, each event with its location and description
    - A saved mood shows only here: no screen sets or shows one
  - What's typed, recorded and picked, on any day, is saved first. Something of it that won't save: no file
- Android's Back closes what is open on top, then takes away the calendar's box for something new, then steps back toward today
  - A day opened from Week or Calendar goes back there, and so does a list, a day or the calendar opened from a day, scrolled as it was left
  - The columns Month opened go back to Month
  - From today it sends the app to the background, never closes it: unsaved text lives in the page
- Each return to the app loads the lists again and renews the session. On a new date, after half an hour away, it opens today, once no dialog is open
  - Except when a tapped notification or widget brought it back: that says where to go
- A page opened while locked comes back after login. After Lock or a lost session, login opens today
- PWA: precaches the app shell only, never `/api/*`, never the speech files

### What a screen is made of

- `PhoneScreen`, which scrolls and keeps its place, around ui-common's generic parts
  - A list: `Section` (heading, link, card), `ListRow`, `AddRow` ("Add a todo")
  - A form: `FormDialog`, `FormRows`, `PickBox`, `Field`, `GrowingText`, `Choice`, `WeekdayPicker`, `Switch`
    - It fills the screen, its buttons above the keyboard. A question or a pick is a small dialog
    - `FormRows` holds all but the name in the form of a todo, event, notification, habit or bucket list item, so each opens nearly empty
      - What the thing always has is on top. Under it is one line with every option, set or not, each rose once set
      - A tap on an option puts its row under the line, where what's set has its row already. It never raises the keyboard
      - Most rows are filled in place, like a time or a location. A repeat, habits, notifications and a notification's days are words that open on a tap, one at a time in each card
      - What's only on or off has a switch in its row
      - A row that keeps the form from saving says why, and stays open
    - `PickBox` is a date or a time in words, and a tap on it opens the phone's picker. A todo's day has that picker in its `Choice`
  - A pick from a longer list: `PickDialog`, in a form a plain `select`. A yes or no: `Confirm` around a button, else `AskDialog`
- `PhoneList` frames each list in Lists but the notifications, `PhoneDaySection` a day's part: both say what didn't load
- A new screen uses them, never a row, card or dialog of its own
- Rose means it can be tapped. A picture that only says something is lavender (`--color-flower`)
  - Except a notification's box in the calendar: lavender, and it can be tapped
  - Deep violet (`--color-special`): a favorite, or a habit's whole week once its goal is met
- Inside `PhoneLayout`, what can be tapped is at least 44px tall at any window width
  - Except in the calendar's columns: the days' names, the all-day strip, closed or opened, and a box too short for it
- Times show as AM and PM, exports too, and are stored as `HH:mm`. A screen shows one with `formatTime` from `dates.ts`

## Saving

- A draft is anything the server doesn't have yet: text typed outside a form dialog, ticks, favorite marks and a set's weekdays
  - Saved once typing pauses, and when the page is hidden
  - Kept until the save works, its editor open or not. One that failed goes out again once the server is reachable
  - In memory only: a page reload loses it
- A form dialog, like a habit's or a todo's, sends nothing until Save
  - A failed save leaves it open with what was typed. Closing it asks before dropping any change
  - Anything new carries its own id, so saving again after a lost reply adds no second one
- Writes to one entry, task or draft run one at a time, so a late response can't put old text back
- An entry's save holds only the fields that changed
- The diary, answers, notes and week notes keep what another device added since the box showed them
- A voice note or photo is kept on the device, encrypted, until the server has it
  - Sent again by itself, a page reload included. It carries its own id, so a repeat stores nothing twice
  - Both wait in one list of unsent files. Photos upload one at a time, and a day's download one at a time
  - At start, the kept ones are read one at a time: together they can outgrow the phone's memory
  - Leaving the screen or hiding the app stops a recording and saves it
- A photo is kept as the file the phone hands over, byte for byte, camera data included. Its type isn't stored: its first bytes say it
  - Its bytes are read once, at the pick, since the gallery's file can change or go
  - One this device can't decode is refused
  - One not checked yet isn't kept: an export misses it, and Lock or closing the app drops it
- A strip above the screen says what failed to save, with "Try again"
- Lock saves first, and asks before losing anything but a photo not checked yet. It then drops every draft, voice note and photo not sent yet
  - A kept file that can't be read is on no screen, but Lock counts it. While the kept ones are still being read, Lock always asks

## Losing the server

- A `fetch` with no response marks the server unreachable, any response marks it reachable
  - No reply within 15 seconds counts as none
  - A POST has a limit only where sending it again is safe: the server may have stored the first
- While unreachable
  - Boot (status failed to load): `ConnectionHelp` replaces the error, and the status is retried once reachable
  - Mid-use: `ConnectionHelp` is a banner, and the screen stays as it was
  - Checked again on "Try again", and when the page becomes visible
- What failed to load has its own "Try again": every part of a screen but a day's lesson, which is left out
- The Tailscale buttons show only inside the Android app

## Transcribing

- `transcribe(blob)` decodes the audio on the main thread, then starts a worker that runs Whisper
- A new worker per run, ended after it: the engine holds around 1 GB
- Nothing comes from outside: the model from `/models/`, the engine's two files from the build
  - The library keeps both in the Cache API (`transformers-cache`), so the download happens once
- `vite.config.ts` swaps the library's WebGPU engine for the plain WASM one
- One run at a time for the whole app; leaving the day or the note it's in, deleting the voice note or "Cancel" aborts and saves nothing
  - A save already sent still lands
- Whisper can hear a word in silence ("you"), so a silent voice note may get a text rather than "No speech found"

## Notifications

- They ring only inside the Android app. A browser shows only those with an end, in today's next line and in the calendar, which opens their forms
  - Today's habits for later have their notification's time there too, with an end or not
- The phone schedules them itself, so they fire with the server unreachable
- The list of them is in the journal, their names encrypted
- One kind: a name, a start, weekdays, on/off, and optionally an end, the day's todos and habits
  - "Show in calendar" gives it an end, stored as a length. One before the start is the next day's
  - Off only stops it ringing: one with an end stays in the calendar, and its habits still name it in Lists
  - Made in Lists or in the calendar, in one form for all of it. Its on/off switch in Lists saves as it's tapped
  - Which habits it holds is picked in its form or in a habit's
- One with no todos and no active habit repeats weekly, for good, and says its name alone
  - One weekly notification per weekday, so yesterday's, still showing, doesn't silence today's
- One that lists todos or habits is scheduled 14 days ahead, a notification per day, since what it says changes
  - With nothing left to list it still fires, its name alone
  - As this phone last knew them: a todo added elsewhere shows after the app is next opened
- An event or a todo with a time can ring too, at its start or up to a day before. A done todo doesn't
  - It says its name alone, or with the start time after it when it rings before
  - A repeating event is scheduled 14 days ahead, since it can start later, skip days or end
- Lock and a lost session take every alarm that names a todo or a habit off the phone: the names are for whoever is unlocked
  - Those of an event, or a notification that lists nothing, stay
- Scheduling an id clears it from the shade: `shell.ts` skips one still showing and already scheduled the same way
- Android refuses notifications: the list is kept, nothing is scheduled, and Lists and a notification's, event's or todo's form set to notify say so
- A tap on one opens what rang, once the app is unlocked and no dialog is open
  - An event: its day in the calendar, its form open
  - A todo or a notification: Today, scrolled to the todo, or to the notification's habits, else its todos
    - Except an open todo planned for a later day: that day
  - Deleted meanwhile, or nothing to show: that day in the calendar, or Today as it is
  - To say what rang, the alarm carries a kind and an id, and an event's day, never a name
- Every page load, return to the app, and change to the notifications, events, todos or habits schedules them all again: a force stop drops alarms
  - Only once all four have loaded. A locked or offline start leaves what is set
- An installed app too old for a plugin hides what needs it

## Widgets

- The Android app's home screen widgets show a copy the page writes (`useWidgets`, `widgetCopy.ts`), next to the phone's calendars, which they read themselves
- It holds 14 days, today first: each day's open todos and habits, and what the journal has in the calendar. Only today's held ones are marked
  - Names, days and times only: never a description, a location, a note or one of the phone's events
- Written once the lists are in, on each change, and as the app is left
- Lock and a lost session remove it
- A tap on a widget opens Today or the calendar, under the same conditions as a notification's
  - The combined one's buttons open a new todo's form, put the cursor in the diary, or focus "Record": never pressed, so a tap can't turn the microphone on

## Tasks

- Which todos show where
  - Today: those planned for it, then others while there are fewer than five
    - First those from the 6 days before ("from Mon"), then coming up, no date, and older
    - One done today stays listed
  - A past day: those done on it, and open ones planned for it
  - A day to come: those planned for it, open or done today
  - Lists: every open one and those done today, under Earlier, Today, Coming up and No date
  - A notification: open ones planned for its day or in the 6 days before
- Carrying over is display only: nothing rewrites `planned_date`
- One dialog adds and edits a whole todo, its checklist included
- One planned for a day can have a time: a start, an end, and how long before the start it notifies, if at all. Picking "None" as its day takes the time off
  - Its row says the time, but not once it's carried over
- A todo can repeat, set in its dialog. Ticking it has the server make the next one
  - The tick sends the next one's checklist, unticked: the server can't untick ciphertext
  - After that tick, or any untick, the list is loaded again: the next one appears or goes
- A todo's, bucket list item's or calendar event's location opens the https link written in it, else a Google Maps search (`mapsUrl.ts`)

## Habits

- A tick marks the shown day, and counts toward the Sunday-to-Saturday week of that day
  - `weekOf` gives that week, not luxon's `startOf("week")`: that starts on Monday
- The server keeps which habits each week asked for and how often. Loading the habits opens the current week there first
  - A phone clock in another week is refused, and the habits load anyway
- A stopped habit keeps its history. New weeks don't ask for it, nor does this one unless its number was reached. Deleting a habit deletes its history
- A habit's optional minimum shows under its name. Doing the minimum is a normal tick

## Dependencies

- `@journal/common` -- the encryption contract
- `@journal/ui-common` -- shared components, composables, SCSS tokens
- `@journal/server` -- types only, for the typed API client

## Integration

- `packages/server` -- serves the built client and its `/api`
- `packages/android` -- loads `/journal`, and asks the page what Back does
