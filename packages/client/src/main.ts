import "@journal/ui-common/styles";

import { hasOverlay } from "@journal/ui-common";
import { createApp } from "vue";

import { setUnauthorizedHandler } from "./api";
import App from "./App.vue";
import {
  recheckExactAlarms,
  recheckNotifications,
  restoreReminders,
} from "./composables/useReminders";
import { flushDrafts } from "./drafts";
import { router } from "./router";
import { clearMorningList, onReminderTap, reminderAvailable } from "./shell";

// A full load, not a router push, so decrypted data held in memory is dropped.
setUnauthorizedHandler(() => {
  const loginUrl = new URL("/login", window.location.origin);
  if (router.currentRoute.value.meta.phone === true) {
    loginUrl.searchParams.set("redirect", "/journal");
  }

  // The morning list's texts are for whoever is unlocked.
  clearMorningList().then(() => window.location.assign(loginUrl));
});

createApp(App).use(router).mount("#app");

// iOS can kill a backgrounded PWA without further events.
window.addEventListener("pagehide", flushDrafts);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushDrafts();
});

if (reminderAvailable) {
  // "phone-home" reads today's date at the time of the tap.
  // Something open keeps its screen.
  onReminderTap(() => {
    if (!hasOverlay()) router.push({ name: "phone-home" });
  });
  restoreReminders();
  // Android's settings may have changed while the app was away.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;

    recheckNotifications();
    recheckExactAlarms();
  });
}
