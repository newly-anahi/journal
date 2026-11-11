import type { CapacitorConfig } from "@capacitor/cli";

// Read at `cap sync` time and copied into the native project.
const url = process.env.JOURNAL_URL;
if (!url) {
  throw new Error(
    "JOURNAL_URL is not set. Run: JOURNAL_URL=https://<host>.<tailnet>.ts.net/journal yarn workspace @journal/android sync",
  );
}

const config: CapacitorConfig = {
  appId: "app.journal.diary",
  appName: "Journal",
  webDir: "www",
  server: {
    url,
    cleartext: false,
    // Shown when the server is unreachable.
    errorPath: "index.html",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
