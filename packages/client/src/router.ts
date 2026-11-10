import { createRouter, createWebHistory } from "vue-router";

import { useAuth } from "./composables/useAuth";
import EntryPage from "./pages/EntryPage.vue";
import HomePage from "./pages/HomePage.vue";
import LoginPage from "./pages/LoginPage.vue";
import NewEntryPage from "./pages/NewEntryPage.vue";
import SetupPage from "./pages/SetupPage.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", component: HomePage },
    { path: "/entries/new", component: NewEntryPage },
    { path: "/entries/:id", component: EntryPage },
    { path: "/setup", component: SetupPage, meta: { public: true } },
    { path: "/login", component: LoginPage, meta: { public: true } },
  ],
});

// The server enforces auth on every API call; this only decides which page to
// show. Status loads on the first navigation, after that the auth actions
// keep it current (a sign-in or lock ends in a router push or a page load).
router.beforeEach(async (to) => {
  const { status, unlocked, loadStatus } = useAuth();
  if (status.value === null) await loadStatus();

  if (status.value?.setUp !== true) {
    return to.path === "/setup" ? true : "/setup";
  }
  if (!unlocked.value) {
    return to.path === "/login" ? true : "/login";
  }
  return to.meta.public === true ? "/" : true;
});
