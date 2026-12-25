import { DateTime } from "luxon";
import { createRouter, createWebHistory } from "vue-router";

import { useAuth } from "./composables/useAuth";
import { messageOf } from "./errors";
import DayPage from "./pages/DayPage.vue";
import EntriesPage from "./pages/EntriesPage.vue";
import EntryPage from "./pages/EntryPage.vue";
import LoginPage from "./pages/LoginPage.vue";
import PhoneBucketPage from "./pages/PhoneBucketPage.vue";
import PhoneCalendarPage from "./pages/PhoneCalendarPage.vue";
import PhoneDayPage from "./pages/PhoneDayPage.vue";
import PhoneJournalPage from "./pages/PhoneJournalPage.vue";
import PhoneQuestionsPage from "./pages/PhoneQuestionsPage.vue";
import PhoneSettingsPage from "./pages/PhoneSettingsPage.vue";
import PhoneTodosPage from "./pages/PhoneTodosPage.vue";
import PromptsPage from "./pages/PromptsPage.vue";
import SetupPage from "./pages/SetupPage.vue";

declare module "vue-router" {
  interface RouteMeta {
    // Reachable without being set up or signed in.
    public?: boolean;
    // The entry list: on a phone it is a screen of its own.
    listScreen?: boolean;
    // Phone journal mode: rendered in PhoneLayout instead of the sidebar layout.
    phone?: boolean;
    // A phone day tab that reads the day's entry: a day without one shows StartDay instead.
    needsEntry?: boolean;
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      // "/" is "write today": the client's local date, read per navigation.
      path: "/",
      name: "home",
      redirect: () => ({
        name: "day",
        params: { date: DateTime.now().toISODate() },
      }),
    },
    { path: "/day/:date", name: "day", component: DayPage },
    {
      // The phone app's journal-only mode (Capacitor loads "/journal").
      path: "/journal",
      name: "phone-home",
      redirect: () => ({
        name: "phone-entry",
        params: { date: DateTime.now().toISODate() },
      }),
    },
    {
      path: "/journal/calendar",
      name: "phone-calendar",
      component: PhoneCalendarPage,
      meta: { phone: true },
    },
    {
      path: "/journal/settings",
      name: "phone-settings",
      component: PhoneSettingsPage,
      meta: { phone: true },
    },
    {
      // Parent of the day-scoped tabs; it shows StartDay for a day with no entry.
      path: "/journal/:date",
      component: PhoneDayPage,
      meta: { phone: true },
      children: [
        { path: "", redirect: { name: "phone-entry" } },
        {
          path: "entry",
          name: "phone-entry",
          component: PhoneJournalPage,
          meta: { needsEntry: true },
        },
        {
          path: "questions/:index?",
          name: "phone-questions",
          component: PhoneQuestionsPage,
          meta: { needsEntry: true },
        },
        { path: "todos", name: "phone-todos", component: PhoneTodosPage },
        { path: "bucket", name: "phone-bucket", component: PhoneBucketPage },
      ],
    },
    {
      path: "/entries",
      name: "entries",
      component: EntriesPage,
      meta: { listScreen: true },
    },
    { path: "/entries/:id", name: "entry", component: EntryPage },
    { path: "/prompts", name: "prompts", component: PromptsPage },
    {
      path: "/setup",
      name: "setup",
      component: SetupPage,
      meta: { public: true },
    },
    {
      path: "/login",
      name: "login",
      component: LoginPage,
      meta: { public: true },
    },
  ],
});

// The server enforces auth on every API call; this only decides which page to
// show. Status loads on the first navigation, after that the auth actions
// keep it current (a sign-in or lock ends in a router push or a page load).
// A failed status load lets the navigation through: App shows the retry screen.
router.beforeEach(async (to) => {
  const { status, statusError, unlocked, loadStatus } = useAuth();

  if (status.value === null) {
    try {
      await loadStatus();
    } catch (e) {
      statusError.value = messageOf(e);
      return true;
    }
  }

  if (status.value?.setUp !== true) {
    return to.name === "setup" ? true : { name: "setup" };
  }
  if (!unlocked.value) {
    if (to.name === "login") return true;

    // A phone-mode page returns there after login.
    const query = to.meta.phone === true ? { redirect: to.fullPath } : {};
    return { name: "login", query };
  }
  return to.meta.public === true ? { name: "home" } : true;
});
