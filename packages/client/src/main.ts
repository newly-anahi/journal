import "@journal/ui-common/styles";

import { createApp } from "vue";

import { setUnauthorizedHandler } from "./api";
import App from "./App.vue";
import { restoreReminder } from "./composables/useReminder";
import { router } from "./router";
import { onReminderTap, reminderAvailable } from "./shell";

// A full load, not a router push, so decrypted data held in memory is dropped.
setUnauthorizedHandler(() => window.location.assign("/login"));

createApp(App).use(router).mount("#app");

if (reminderAvailable) {
  // "phone-home" reads today's date at the time of the tap.
  onReminderTap(() => router.push({ name: "phone-home" }));
  restoreReminder();
}
