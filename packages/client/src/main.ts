import "@journal/ui-common/styles";

import { createApp } from "vue";

import { setUnauthorizedHandler } from "./api";
import App from "./App.vue";
import { holdTap, holdWidgetTap } from "./composables/useNotificationTap";
import { flushDrafts } from "./drafts";
import { forgetMemory } from "./memory";
import { router } from "./router";
import {
  hideListed,
  onReminderTap,
  onWidgetTap,
  reminderAvailable,
  removeWidgetCopy,
  widgetsAvailable,
} from "./shell";

// A full load, not a router push, so decrypted data held in memory is dropped.
setUnauthorizedHandler(() => {
  forgetMemory();
  // Todo and habit names are for whoever is unlocked.
  // Neither rejects.
  Promise.all([removeWidgetCopy(), hideListed()]).then(() =>
    window.location.assign("/login"),
  );
});

createApp(App).use(router).mount("#app");

// iOS can kill a backgrounded PWA without further events.
window.addEventListener("pagehide", flushDrafts);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushDrafts();
});

if (reminderAvailable) {
  // Held until the journal is unlocked, and nothing is open.
  onReminderTap(holdTap);
}
if (widgetsAvailable) onWidgetTap(holdWidgetTap);
