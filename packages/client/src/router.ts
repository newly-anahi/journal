import { DateTime } from "luxon";
import { createRouter, createWebHistory, type RouteLocation } from "vue-router";

import { useAuth } from "./composables/useAuth";
import { messageOf } from "./errors";
import { dayFromParam } from "./phoneRoutes";
import DayPage from "./pages/DayPage.vue";
import EntriesPage from "./pages/EntriesPage.vue";
import EntryPage from "./pages/EntryPage.vue";
import LoginPage from "./pages/LoginPage.vue";
import PhoneDayPage from "./pages/PhoneDayPage.vue";
import PhonePastPage from "./pages/PhonePastPage.vue";
import PhoneSetPage from "./pages/PhoneSetPage.vue";
import PhoneSetsPage from "./pages/PhoneSetsPage.vue";
import PhoneSettingsPage from "./pages/PhoneSettingsPage.vue";
import PhoneTodosPage from "./pages/PhoneTodosPage.vue";
import PhoneWeekPage from "./pages/PhoneWeekPage.vue";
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
        name: "phone-day",
        params: { date: DateTime.now().toISODate() },
      }),
    },
    {
      path: "/journal/week",
      name: "phone-week",
      component: PhoneWeekPage,
      meta: { phone: true },
    },
    {
      path: "/journal/todos",
      name: "phone-todos",
      component: PhoneTodosPage,
      meta: { phone: true },
    },
    {
      path: "/journal/past",
      name: "phone-past",
      component: PhonePastPage,
      meta: { phone: true },
    },
    {
      path: "/journal/settings",
      name: "phone-settings",
      component: PhoneSettingsPage,
      meta: { phone: true },
    },
    // Above the day, so "sets" is never read as a date.
    {
      path: "/journal/sets",
      name: "phone-sets",
      component: PhoneSetsPage,
      meta: { phone: true },
    },
    {
      path: "/journal/sets/:id",
      name: "phone-set",
      component: PhoneSetPage,
      meta: { phone: true },
    },
    {
      path: "/journal/:date",
      name: "phone-day",
      component: PhoneDayPage,
      meta: { phone: true },
    },
    {
      path: "/journal/:date/questions/:set/:index?",
      name: "phone-question",
      component: PhoneDayPage,
      meta: { phone: true },
    },
    // Addresses from before the day was one screen.
    { path: "/journal/calendar", redirect: { name: "phone-past" } },
    ...["entry", "todos", "bucket", "questions"].map((tab) => ({
      path: `/journal/:date/${tab}`,
      redirect: (to: RouteLocation) => ({
        name: "phone-day",
        params: { date: to.params.date },
      }),
    })),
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
  if (to.name === "phone-day" || to.name === "phone-question") {
    const param = [to.params.date].flat().at(0) ?? "";
    const date = dayFromParam(param, DateTime.now().toISODate());
    if (date !== param) return { name: "phone-day", params: { date } };
  }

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
