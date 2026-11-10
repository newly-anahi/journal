import "@journal/ui-common/styles";

import { createApp } from "vue";

import { setUnauthorizedHandler } from "./api";
import App from "./App.vue";
import { router } from "./router";

// A full load, not a router push, so decrypted data held in memory is dropped.
setUnauthorizedHandler(() => window.location.assign("/login"));

createApp(App).use(router).mount("#app");
