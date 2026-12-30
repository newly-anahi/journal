# Journal

Personal journaling app — voice recordings, free-form entries, and question prompts. See [PLAN.md](./PLAN.md) for architecture and roadmap.

## Setup

**macOS:**

```sh
# Homebrew -- skip if you already have it
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

brew install volta && volta setup   # then open a new terminal
brew install --cask docker          # then launch it once from Applications

yarn install
yarn setup                          # Postgres up + migrations applied
yarn dev                            # server :3000, client :5173 (proxies /api)
```

**Linux:**

```sh
curl https://get.volta.sh | bash    # then open a new terminal

curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"     # then log out/in; RPM distros also need: sudo systemctl enable --now docker

yarn install
yarn setup
yarn dev
```

**Windows:** use WSL (make Windows understand Linux) and follow the Linux block above inside it. Docker Desktop's
Windows install can still run outside WSL if you want:

```powershell
winget install Volta.Volta
winget install Docker.DockerDesktop   # then launch it once from the Start menu
```

_Asides, for when something doesn't work:_

- **Volta** — pins Node + Yarn from the `volta` field in `package.json`
  (currently node 24.18.0 / yarn 4.17.1), auto-activates on `cd`, nothing to
  run by hand after `volta setup`. No `nvm use`/`corepack enable` needed.
  If `node --version` doesn't match: something else (old Homebrew `node`,
  leftover nvm) is winning your `PATH` — check `which node`.
- **Docker** — `docker info` has to succeed before `yarn setup` will work.
  Installed ≠ running; Docker Desktop (or the Linux daemon) needs to actually
  be started once, and on Linux your user needs to be in the `docker` group
  (see above) or every `docker` command needs `sudo`.
- **`yarn setup`** — `docker compose up -d --wait` (returns once Postgres is
  healthy) then `yarn db:upgrade`. Generated query files are committed, so
  setup needs no codegen and no piqued binary.

## After you add a migration

```sh
curl https://raw.githubusercontent.com/zwade/piqued/refs/heads/master/rust/piqued/scripts/install.sh | bash   # once
yarn db:new <name>   # write both SQL files
DB_NAME=journal_e2e yarn db:upgrade
yarn db:codegen      # regenerates packages/db/src/{postgres,tables}.ts, commit them
```

- Without `DB_NAME`, `yarn db:upgrade` changes the local `journal` database, which may hold a real journal
- Before `db:codegen`, point the `uri` in `piqued.toml` at `journal_e2e`, and put it back after

_Aside: the `piqued` binary is pinned upstream at **0.7.12**. It writes to
`/usr/local/bin` and asks for your `sudo` password interactively, so it has to
be run by hand in a real terminal. No native Windows build (its installer needs
`uname`/`arch`): use WSL._

## Workspaces

| Package              | Purpose                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `@journal/common`    | Crypto contract (browser-safe) + env settings (Node-only, `./node`). |
| `@journal/db`        | Piqued connection, queries, migrations. See `packages/db/CLAUDE.md`. |
| `@journal/ui-common` | Shared Vue components/composables.                                   |
| `@journal/client`    | Vite + Vue 3 app. Consumes the server's `AppType` for typed RPC.     |
| `@journal/server`    | Hono API on Node. Exports `AppType` from `src/app.ts`.               |
| `@journal/android`   | Capacitor Android shell that loads the server's `/journal` screens.  |

Internal packages export TypeScript source directly (no build step) — Vite and tsx consume `.ts` from workspace deps as-is.

## Scripts

- `yarn dev` — hand-rolled runner (`scripts/dev.ts`) spawns both dev servers, prefixed output, dies together
- `yarn typecheck` — `tsc`/`vue-tsc --noEmit` across all workspaces
- `yarn lint` / `yarn lint:fix` — ESLint across the repo
- `yarn format` / `yarn format:check` — Prettier across the repo
- `yarn build` — type-check + production build of the client
- `yarn model:fetch`: download the speech model (see "Speech to text")
- `yarn setup` — Postgres up, migrations applied
- `yarn db:up` / `yarn db:down` — Postgres container
- `yarn db:new <name>` / `yarn db:upgrade` — create / apply piqued migrations (see `packages/db/CLAUDE.md`)
- `yarn kill` — kills whatever listens on the dev ports (3000, 5173), for a stale process after an unclean `yarn dev` shutdown ("port already in use" on next run)

## Config

```sh
cp .env.example .env   # defaults already work; edit only if you need to change something
```

_Aside: everything reads through one typed `settings` object
(`packages/common/src/settings.ts`) parsed once at startup — a bad value
fails immediately with a clear error instead of surfacing later._

## Speech to text

```sh
yarn model:fetch    # once, for local use
```

- Docker image: fetches the model itself, the build needs internet
- Phone: downloads 77 MB of model (plus a 14 MB engine) on first use

## Host on this Mac

Prod stack on your own Mac, reached over Tailscale. Run from the repo root.

- Tailscale = a private network between your devices. Only devices signed in to your account can reach the journal
- Hostnames below: `<machine-name>` is your Mac's name, `<tailnet>` is your tailnet name. Both show up in step 5

### 1. Tailscale

1. Install the Tailscale app on the Mac (Mac App Store or tailscale.com), sign in, connect
2. Open https://login.tailscale.com/admin and go to the **DNS** tab
   - The tailnet name is shown on this page
   - Click "Enable MagicDNS"
   - Further down the same page, click "Enable HTTPS" (HTTPS Certificates)

### 2. Free port 3000 and start Docker

- Stop `yarn dev` if it is running (Ctrl+C in its terminal). Dev and prod both use port 3000 on the Mac
- Open Docker Desktop and wait until it says it is running

```sh
docker info > /dev/null && echo docker ok     # prints "docker ok"
```

### 3. Secrets

```sh
cp .env.prod.example .env.prod
code .env.prod                     # or any editor
openssl rand -base64 32            # paste the output right after DB_PASSWORD=
openssl rand -base64 48            # paste the output right after SESSION_SECRET=
```

- No spaces, no quotes: `DB_PASSWORD=abc123...`
- Save the file. Nobody types these anywhere, the containers read the file
- Changing `SESSION_SECRET` later logs every device out
- `.env.prod` is gitignored

### 4. Start

```sh
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
curl http://127.0.0.1:3000/api/health    # prints {"status":"ok",...}
```

- The first build takes a few minutes
- The app runs the database migrations itself on start
- If the curl does not print `ok`, wait a minute and retry, then read the log:

```sh
docker compose -f docker-compose.prod.yml --env-file .env.prod logs app
```

_Aside: the compose file is named `journal-prod`, so this stack never touches the dev `db-data` volume._

### 5. HTTPS on the tailnet

```sh
tailscale serve --bg 3000
# if `tailscale` is not found:
/Applications/Tailscale.app/Contents/MacOS/Tailscale serve --bg 3000
```

Check:

```sh
tailscale serve status                         # same command, same fallback as above
curl https://<machine-name>.<tailnet>.ts.net/api/health    # prints {"status":"ok",...}
```

- `serve status` prints the https URL (`https://<machine-name>.<tailnet>.ts.net`) and a line `|-- / proxy http://127.0.0.1:3000`
- Use that exact URL everywhere below

### 6. First login

- Open the https URL in the browser on the Mac
- Run setup and choose your passphrase
  - Do this before anyone else can reach the Mac. Whoever runs setup first owns the instance

### Switching back to dev

```sh
docker compose -f docker-compose.prod.yml --env-file .env.prod stop
yarn dev
```

### Keep it running

Docker Desktop at login: Settings > General > "Start Docker Desktop when you sign in".

_Aside: `restart: unless-stopped` then brings the stack back after a reboot._

Keep the Mac awake: System Settings > Battery (or Energy) > "Prevent automatic sleeping when the display is off", on the power adapter.

- **The server is down while the Mac sleeps, is shut down, or has its lid closed.** The lid sleeps the Mac unless it is on power with an external display

### Troubleshooting

- **The build takes Docker down, and the journal with it**: Docker Desktop ran out of memory
  - Restart Docker Desktop, the journal starts again by itself. Then build again
  - Docker Desktop has been running for weeks? Restart it before you build
- Browser says "Server not found" or cannot resolve the `ts.net` name, but `curl` works
  - The browser's own secure DNS bypasses Tailscale
  - Firefox: Settings, search "DNS", set DNS over HTTPS to Off (or add `ts.net` as an exception)
  - Chrome (desktop or Android): Settings > Privacy and security > Use secure DNS, off
  - On the phone, also check the Tailscale app is connected
- Page loads but API calls say `{"error":"Internal error"}`
  - The database is down: Docker Desktop is not running
  - Dev: `yarn db:up`
- `up` fails with port 3000 in use
  - `yarn dev` is still running, stop it
- `yarn install --immutable` fails in the Docker build with "lockfile would have been modified"
  - A workspace's `package.json` is missing from the Dockerfile's `COPY` list
  - Every `packages/*/package.json` must be copied

### Nightly backups

Nightly backups (launchd, keeps the last 14):

- Until the Google copy is set up (next section), each run ends with "Journal copy to Google failed"
  - The local backup is still made

```sh
mkdir -p backups ~/Library/LaunchAgents    # launchd will not create the log dir
sed "s|__REPO__|$PWD|g" scripts/com.journal.backup.plist > ~/Library/LaunchAgents/com.journal.backup.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.journal.backup.plist
launchctl kickstart gui/$(id -u)/com.journal.backup    # run once now
tail backups/backup.log                                 # last run
ls backups/*/                                           # a month's voice notes and photos in files/, a dir per backup
```

- A backup is `backups/<month>/<timestamp>/`: the database, and `files.txt` listing its voice notes and photos
  - Its voice notes and photos are in `backups/<month>/files/`, each copied once a month
  - Ones from before month folders are `backups/<timestamp>/`, voice notes and photos included
- To restore one, see "Restore a backup"

_Aside: launchd runs a 03:00 job missed while the Mac slept right after it wakes, which cron does not. Remove it with `launchctl bootout gui/$(id -u)/com.journal.backup`._

Moving to a VPS later:

```sh
bash scripts/backup.sh             # here
# then restore that backup dir on the VPS, see "Deploy to a VPS"
```

- The `ts.net` URL changes, so reinstall the phone app from the new URL
- Then stop this Mac's stack and nightly job, see "Restore a backup"

### Copy backups to Google Cloud

Once set up, every backup is also copied to a private Google Cloud Storage bucket. Run from the repo root.

1. Install the tools and sign in

```sh
brew install rclone
brew install --cask google-cloud-sdk
gcloud auth login
```

2. Make a project
   - Note the id somewhere that isn't the Mac or the phone
     - A restore on a new machine needs it
   - Keep this terminal open, the next steps use `$PROJECT`

```sh
PROJECT=journal-$(openssl rand -hex 4)
gcloud projects create "$PROJECT"
echo "$PROJECT"
```

3. Link billing to that project at https://console.cloud.google.com/billing/projects (a card is needed), then turn on the APIs

```sh
gcloud services enable storage.googleapis.com iam.googleapis.com --project "$PROJECT"
```

4. Make the bucket

```sh
gcloud storage buckets create "gs://$PROJECT-backups" --project "$PROJECT" --location us-east1 \
  --uniform-bucket-level-access --public-access-prevention \
  --lifecycle-file scripts/offsite-lifecycle.json
```

5. Make a key that can add and read, but not delete or overwrite
   - It lives outside the repo

```sh
gcloud iam service-accounts create journal-backup --project "$PROJECT"
gcloud storage buckets add-iam-policy-binding "gs://$PROJECT-backups" \
  --member "serviceAccount:journal-backup@$PROJECT.iam.gserviceaccount.com" --role roles/storage.objectCreator
gcloud storage buckets add-iam-policy-binding "gs://$PROJECT-backups" \
  --member "serviceAccount:journal-backup@$PROJECT.iam.gserviceaccount.com" --role roles/storage.objectViewer
mkdir -p ~/.config/journal && chmod 700 ~/.config/journal
gcloud iam service-accounts keys create ~/.config/journal/backup-key.json \
  --iam-account "journal-backup@$PROJECT.iam.gserviceaccount.com"
```

6. Point rclone at the bucket

```sh
rclone config create journal-gcs "google cloud storage" \
  service_account_file="$HOME/.config/journal/backup-key.json" bucket_policy_only=true no_check_bucket=true
rclone config create journal-offsite alias remote="journal-gcs:$PROJECT-backups"
```

7. Test it

```sh
bash scripts/backup.sh             # ends with "Offsite copies up to date"
rclone lsf journal-offsite:        # lists the months, and backups from before month folders
```

Then test the alarm:

```sh
ENV_FILE=/dev/null bash scripts/backup.sh    # fails on purpose, touches no backup: shows "Journal backup failed"
```

- No notification? System Settings > Notifications > Script Editor, allow it

8. Sign out of Google
   - That login can delete the bucket, and backups use only the key

```sh
gcloud auth revoke
```

Good to know:

- Google can read dates, ids, counts and lengths, like how much you wrote on a day, how long each voice note is, how many photos a day has, when you picked each and how big it is, or how many days a week a habit is for
  - Also the times, days and lengths of notifications, events and todos, how long before an event or a todo rings, and which habits go together
  - Never what was written, said or photographed
- Whoever holds a copy can try passphrases against it, so it has to be a strong one
- Lose the passphrase, and nobody can read what you wrote, you included
- The bucket deletes copies older than 180 days, not the script
  - If backups stop, the last copies run out too
  - A month's voice notes and photos are uploaded once, and expire 180 days after that
  - So a backup more than about 150 days old may come back with some voice notes and photos missing
- A failed nightly run shows a Mac notification
  - "Journal backup failed": no backup that night
  - "Journal copy to Google failed": the backup is on this Mac only
- A run that never starts shows nothing
  - Look at `rclone lsf journal-offsite:` now and then

### Restore a backup

- Restoring one from `backups/`? Copy it out first, with its month's voice notes and photos: `mkdir -p ~/journal-restore/<month> && cp -R backups/<month>/files backups/<month>/<timestamp> ~/journal-restore/<month>/`
  - A new backup can delete the oldest
  - One from before month folders is a single folder: `cp -R backups/<timestamp> ~/journal-restore/`
  - Then run the `restore.sh` line below, with no `rclone` lines
- Restoring replaces the journal with the backup's
  - If the current data matters, run `bash scripts/backup.sh` first

```sh
rclone lsf journal-offsite:                 # pick a month
rclone lsf journal-offsite:<month>          # pick a timestamp
rclone copy journal-offsite:<month>/files ~/journal-restore/<month>/files &&
  rclone copy journal-offsite:<month>/<timestamp> ~/journal-restore/<month>/<timestamp> &&
  bash scripts/restore.sh ~/journal-restore/<month>/<timestamp>
```

- It ends by saying how many voice note and photo files it put in, and whether any are missing
  - Missing: the backup lists them, and its month's `files/` doesn't hold them
  - Copy again and rerun `restore.sh`
  - For a backup over about 150 days old, Google may have deleted them: accept it
- A backup from before month folders is one folder: `rclone copy journal-offsite:<timestamp> ~/journal-restore/<timestamp>`, then restore that

On a new machine:

- It needs the Google login, the project id and the passphrase
  - Keep all three off the Mac and the phone

1. "Copy backups to Google Cloud", step 1
2. `PROJECT=<project id>`
   - `gcloud projects list` shows it
3. Step 5 of that section, from `mkdir` on
4. Its step 6
5. Its step 8, to sign out
6. "Host on this Mac", steps 1 to 4
   - New secrets are fine
   - Don't run setup
7. Restore, with the commands above
8. "Host on this Mac", step 5, then log in with your passphrase
9. "Nightly backups"
   - Until then nothing backs up this machine, and nothing says so

The old machine:

- Lost or stolen: delete its key in the Google Cloud console
- Still alive (you moved to a new Mac or a VPS): stop its stack and remove its nightly job
  - Else it keeps uploading its old journal next to the new one

```sh
# on the old Mac, from the repo root
docker compose -f docker-compose.prod.yml --env-file .env.prod stop
launchctl bootout gui/$(id -u)/com.journal.backup && rm ~/Library/LaunchAgents/com.journal.backup.plist
```

## Deploy to a VPS

One VPS, reachable only over Tailscale. Run on the VPS unless marked _local_.

```sh
# Docker + Tailscale
curl -fsSL https://get.docker.com | sh
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --ssh            # log in, then reconnect over the tailnet

# Firewall: nothing reachable except over Tailscale (SSH included)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow in on tailscale0
sudo ufw enable

# Code + secrets
git clone <repo-url> journal && cd journal
echo "DB_PASSWORD=$(openssl rand -base64 32 | tr -d '/+=')" > .env.prod
echo "SESSION_SECRET=$(openssl rand -base64 48)" >> .env.prod   # template: .env.prod.example

# Start (db, migrations, app on 127.0.0.1:3000)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

# HTTPS on the tailnet
sudo tailscale serve --bg 3000     # https://<host>.<tailnet>.ts.net
```

- **HTTPS is required.** `crypto.subtle`, `getUserMedia`, service workers and the `Secure` session cookie all need a secure context. Plain `http://<ip>:3000` will not work. `tailscale serve` provides the certificate; enable HTTPS in the tailnet admin console first
- **Docker bypasses ufw** for published ports. The compose file publishes only `127.0.0.1:3000`, and `db` publishes nothing
- **The app refuses to start without `SESSION_SECRET`** (`docker compose -f docker-compose.prod.yml logs app`)

Restoring a backup on the VPS (moving an existing instance):

```sh
# old host
bash scripts/backup.sh
ssh <vps> mkdir -p journal/backups/<month> &&
  scp -r backups/<month>/files backups/<month>/<timestamp> <vps>:journal/backups/<month>/

# VPS, from the repo dir
bash scripts/restore.sh backups/<month>/<timestamp>

# then, before anyone else can reach the host: open the https URL and LOG IN with your passphrase
```

- **Do not run setup after a restore.** The account came over in the backup, so log in
- **Stop the old host's stack and nightly job**, see "Restore a backup"
- **Never copy the Docker volume.** `backup.sh` and `restore.sh` are the supported move path
- **Fresh deploy with no journal to move: run setup right after the first deploy.** Whoever calls setup first owns the instance

Update:

```sh
bash scripts/backup.sh
git pull
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

Postgres major upgrade (the data directory is not compatible across majors):

```sh
bash scripts/backup.sh
# edit the `image: postgres:17` tag in docker-compose.prod.yml
docker compose -f docker-compose.prod.yml --env-file .env.prod down -v   # -v deletes db-data AND audio: restore refills both
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
bash scripts/restore.sh backups/<month>/<timestamp from step 1>
```

Backups (nightly, keeps the last 14):

```sh
(crontab -l 2>/dev/null; echo "0 3 * * * cd $HOME/journal && bash scripts/backup.sh >> backups.log 2>&1") | crontab -
```

- To restore one, see "Restore a backup"
- `backup.sh` uploads to Google Cloud, see "Copy backups to Google Cloud". Until that works here, each run fails after the local backup
  - Bucket already made:
    1. `sudo apt install rclone`
    2. `mkdir -p ~/.config/journal && chmod 700 ~/.config/journal`
    3. Copy the key file from the Mac to the same path, `~/.config/journal/backup-key.json`
    4. Run step 6 with `PROJECT` set
  - None yet: do steps 1 to 5 and 8 on the Mac first
- A failed run there shows only in `backups.log`, there's no notification
- Without that copy, losing the VPS loses everything

## Android app

A WebView that loads the live journal over Tailscale. Build and install it yourself, no Play Store.

- Menu names below vary a little by phone maker. If one is missing, search the Settings app for it

### Phone and Mac prep

1. Install the Tailscale app on the phone, sign in with the same account as the Mac, connect
2. Check the journal loads in the phone's Chrome
   - Open `https://<machine-name>.<tailnet>.ts.net/journal`
   - It must load before you build the app. If it does not, see "Troubleshooting" under "Host on this Mac"
3. Install Android Studio on the Mac (developer.android.com/studio)
   - First launch runs a setup wizard that downloads the Android SDK: accept the defaults
4. Turn on USB debugging on the phone
   - Settings > About phone > tap "Build number" 7 times (this unlocks Developer options)
   - Settings > System > Developer options > USB debugging on
5. Plug the phone into the Mac with a data cable (a charge-only cable will not work)
   - Accept the "Allow USB debugging?" prompt on the phone

### Build and install

```sh
JOURNAL_URL=https://<machine-name>.<tailnet>.ts.net/journal yarn workspace @journal/android sync
yarn workspace @journal/android open    # opens Android Studio
```

In Android Studio:

1. Pick your phone in the device dropdown at the top
   - If it is not listed, redo step 4 and 5 above
2. Press Run (green triangle)
   - The first Gradle sync can take several minutes
   - Success: the journal app opens on the phone

Or an APK instead: Build > Build APK(s), copy it to the phone and open it (allow "Install unknown apps" when asked).

First launch: log in with your passphrase.

- _Aside: the key is remembered in the app's own storage, separate from the phone browser's, so you log in once per install_

Changing hosts later (laptop to VPS):

```sh
JOURNAL_URL=https://<new-host>.<tailnet>.ts.net/journal yarn workspace @journal/android sync
# then rebuild and reinstall from Android Studio
```

- **"Can't reach your journal"**: Tailscale is off, the computer running the journal is asleep, or `JOURNAL_URL` is wrong
  - "Turn on Tailscale" connects it, and the journal loads once it answers
  - Nothing happens? "Open Tailscale", connect there, then "Try again"
  - Also check the secure-DNS bullet under "Troubleshooting" in "Host on this Mac"
  - The buttons need a new APK: rebuild and reinstall an app installed earlier
- **`sync` fails with "JOURNAL_URL is not set"**: pass it as shown above
- The URL lives only in the gitignored `packages/android/android/app/src/main/assets/capacitor.config.json`, never in git
- Client changes reach the phone on reload. Only shell changes (icon, permissions, URL, native code) need a rebuild
- Launcher icons come from `packages/android/assets` (copies of the PWA icon). Regenerate with `yarn workspace @journal/android icons`
- The first time you record, Android asks for microphone access
- Notifications: in Lists, under Habits, or made in the calendar. Each has a name, a start time, days, an optional end time, and can list today's todos
  - Habits are chosen in the notification's form, or in the habit's dialog
  - They are part of the journal: a new phone gets them back on login
    - Android hasn't allowed them there yet: allow them in its settings, or turn one off and on
  - Its name and the todo and habit names show on the lock screen
  - One that lists todos or habits is planned 14 days ahead. It stops while the journal is locked
  - "Allow exact time" shows when Android would let them arrive late: it opens "Alarms & reminders"
  - Pop-up and sound are Android's "Reminders" notification category. Some phones' battery savers delay or block them
  - Needs a new APK on an app installed before notifications
- Google Calendar: on the Calendar tab, "Allow" lets the app read the calendars on the phone
  - It reads them from Android's calendar store, where Google's sync puts them. No Google sign-in, and nothing is written
  - Events stay on the screen: never sent to the journal's server, stored or exported
  - "Open in calendar" on an event opens it in the calendar app. An app installed earlier needs installing again to have it
  - Refused for good? Allow it in the app's page in Android's settings, under Permissions
  - Needs a new APK on an app installed earlier: rebuild and reinstall

## Install on your phone

- Tailscale must be on, on the phone, or the `ts.net` URL will not load
  - If the browser says "Server not found", see the secure-DNS bullet under "Troubleshooting" in "Host on this Mac"
- iPhone: open the `ts.net` URL in Safari, Share, Add to Home Screen
- Android: open the `ts.net` URL in Chrome, menu, Install app
- Updates apply by themselves the next time the app opens online

## Known risk

`vue-tsc` throwing compiler-internal errors in `.vue` files → TS 6 pairing issue:

```sh
yarn add -D typescript@^5.9.3   # from the repo root; then re-run: yarn install
```
