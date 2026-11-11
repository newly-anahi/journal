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
yarn db:upgrade
yarn db:codegen      # regenerates packages/db/src/{postgres,tables}.ts, commit them
```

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
| `@journal/android`   | Capacitor Android shell that loads the server's `/journal` mode.     |

Internal packages export TypeScript source directly (no build step) — Vite and tsx consume `.ts` from workspace deps as-is.

## Scripts

- `yarn dev` — hand-rolled runner (`scripts/dev.ts`) spawns both dev servers, prefixed output, dies together
- `yarn typecheck` — `tsc`/`vue-tsc --noEmit` across all workspaces
- `yarn lint` / `yarn lint:fix` — ESLint across the repo
- `yarn format` / `yarn format:check` — Prettier across the repo
- `yarn build` — type-check + production build of the client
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

### 6. First login: pick one path

**Fresh start** (no journal to move):

- Open the https URL in the browser on the Mac
- Run setup and choose your passphrase
  - Do this before anyone else can reach the Mac. Whoever runs setup first owns the instance

**Moving your existing journal** (the local dev one, same Mac):

1. Start the dev database and bring it to the current schema
   - Docker Desktop must be running

   ```sh
   yarn db:up
   yarn db:upgrade
   ```

2. Set your real passphrase in dev
   - This creates the account the encryption needs

   ```sh
   yarn dev
   ```

   - Open http://localhost:5173, set up your passphrase, then Ctrl+C

3. Encrypt what is already stored

   ```sh
   yarn db:encrypt-existing
   ```

   - It asks for that passphrase
   - Safe to rerun
   - Must come before the dump, never after

4. Stop `yarn dev` (port 3000) and start prod: do steps 2 to 5 above if you have not yet
5. Dump dev, restore into prod

   ```sh
   mkdir -p backups/first packages/server/uploads
   docker compose exec -T db pg_dump -U journal --clean --if-exists --no-owner journal | gzip > backups/first/db.sql.gz
   tar -C packages/server/uploads -cf backups/first/audio.tar .
   bash scripts/restore.sh backups/first
   ```

   - The `tar` line is not optional: `restore.sh` exits if `audio.tar` is missing. With no recordings it makes an empty tar
   - Plain `docker compose` (no `-f`) is the dev project. `restore.sh` uses the prod project, so one machine holds both
   - Check: `ls -l backups/first` lists `db.sql.gz` and `audio.tar`

6. Open the https URL and **log in** with your passphrase
   - Do not run setup: the account came over in the dump
7. Delete the dumps, they hold your real journal

   ```sh
   rm -rf backups/first
   ```

   - Also delete any older dumps made before you ran `yarn db:encrypt-existing`, they hold plaintext
   - Never copy the Docker volume, see "Deploy to a VPS"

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

```sh
mkdir -p backups ~/Library/LaunchAgents    # launchd will not create the log dir
sed "s|__REPO__|$PWD|g" scripts/com.journal.backup.plist > ~/Library/LaunchAgents/com.journal.backup.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.journal.backup.plist
launchctl kickstart gui/$(id -u)/com.journal.backup    # run once now
tail backups/backup.log                                 # last run
ls backups                                              # one dir per backup
bash scripts/restore.sh backups/<timestamp>             # restore one
```

_Aside: launchd runs a 03:00 job missed while the Mac slept right after it wakes, which cron does not. Remove it with `launchctl bootout gui/$(id -u)/com.journal.backup`._

Moving to a VPS later:

```sh
bash scripts/backup.sh             # here
# then restore that backup dir on the VPS, see "Deploy to a VPS"
```

- The `ts.net` URL changes, so reinstall the phone app from the new URL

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

First deploy, moving the local database:

```sh
# local (Docker running, dev DB up: yarn db:up && yarn db:upgrade)
yarn dev                           # open http://localhost:5173, set up your real passphrase, then Ctrl+C
yarn db:encrypt-existing           # always first: the dump must come after it
mkdir -p packages/server/uploads
docker compose exec -T db pg_dump -U journal --clean --if-exists --no-owner journal | gzip > journal.sql.gz
tar -C packages/server/uploads -cf audio.tar .     # not optional: restore.sh exits without it (empty tar if no recordings)
scp journal.sql.gz audio.tar <vps>:journal/

# VPS, from the repo dir
mkdir -p backups/first && mv journal.sql.gz backups/first/db.sql.gz && mv audio.tar backups/first/audio.tar
bash scripts/restore.sh backups/first

# then, before anyone else can reach the host: open the https URL and LOG IN with your passphrase
```

- **Do not run setup after a restore.** The account came over in the dump, so log in
- **Dump after `yarn db:encrypt-existing`, never before.** Postgres keeps old plaintext in dead tuples and WAL, so a dump taken earlier carries it
- **Never copy the Docker volume**, only a post-encryption dump: the volume holds that old plaintext
- **Delete local dumps taken before encryption** (`rm journal.sql.gz` and any older `*.sql.gz`)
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
bash scripts/restore.sh backups/<timestamp from step 1>
```

Backups (nightly, keeps the last 14):

```sh
(crontab -l 2>/dev/null; echo "0 3 * * * cd $HOME/journal && bash scripts/backup.sh >> backups.log 2>&1") | crontab -
bash scripts/restore.sh backups/<timestamp>   # restore one
```

- Backups hold ciphertext apart from dates and ids, so they are safe to copy offsite
- Offsite copy is a marked hook at the bottom of `scripts/backup.sh`, not wired to any target yet
- Without `backups/` copied off the VPS, losing the VPS loses everything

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

- **"Can't reach your journal server -- is Tailscale on?"** is the placeholder screen. The app could not load the URL: turn Tailscale on, check the server is up, check `JOURNAL_URL`
  - Also check the secure-DNS bullet under "Troubleshooting" in "Host on this Mac"
- **`sync` fails with "JOURNAL_URL is not set"**: pass it as shown above
- The URL lives only in the gitignored `packages/android/android/app/src/main/assets/capacitor.config.json`, never in git
- Client changes reach the phone on reload. Only shell changes (icon, permissions, URL) need a rebuild
- Launcher icons come from `packages/android/assets` (copies of the PWA icon). Regenerate with `yarn workspace @journal/android icons`
- The first time you record, Android asks for microphone access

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
