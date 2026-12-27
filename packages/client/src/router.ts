import { DateTime } from "luxon";
import { createRouter, createWebHistory, type RouteLocation } from "vue-router";

import { useAuth } from "./composables/useAuth";
import { messageOf } from "./errors";
import { dayFromParam } from "./phoneRoutes";
import LoginPage from "./pages/LoginPage.vue";
import PhoneCalendarPage from "./pages/PhoneCalendarPage.vue";
import PhoneDatePage from "./pages/PhoneDatePage.vue";
import PhoneListsPage from "./pages/PhoneListsPage.vue";
import PhoneMonthPage from "./pages/PhoneMonthPage.vue";
import PhoneNotePage from "./pages/PhoneNotePage.vue";
import PhoneNotificationPage from "./pages/PhoneNotificationPage.vue";
import PhoneSetPage from "./pages/PhoneSetPage.vue";
import PhoneSettingsPage from "./pages/PhoneSettingsPage.vue";
import PhoneWeekPage from "./pages/PhoneWeekPage.vue";
import SetupPage from "./pages/SetupPage.vue";

declare module "vue-router" {
  interface RouteMeta {
    // Reachable without being set up or signed in, and with no frame.
    public?: boolean;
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
        name: "phone-day",
        params: { date: DateTime.now().toISODate() },
      }),
    },
    {
      // What the Android app loads.
      path: "/journal",
      name: "phone-home",
      redirect: () => ({
        name: "phone-day",
        params: { date: DateTime.now().toISODate() },
      }),
    },
    { path: "/journal/week", name: "phone-week", component: PhoneWeekPage },
    { path: "/journal/lists", name: "phone-lists", component: PhoneListsPage },
    {
      path: "/journal/calendar/month",
      name: "phone-month",
      component: PhoneMonthPage,
    },
    // For an app updated while on it.
    { path: "/journal/past", redirect: { name: "phone-month" } },
    {
      path: "/journal/settings",
      name: "phone-settings",
      component: PhoneSettingsPage,
    },
    { path: "/journal/sets/:id", name: "phone-set", component: PhoneSetPage },
    {
      path: "/journal/notifications/:id",
      name: "phone-notification",
      component: PhoneNotificationPage,
    },
    {
      path: "/journal/notes/:id",
      name: "phone-note",
      component: PhoneNotePage,
    },
    // One component for both, so a question leaves its day as it was.
    { path: "/journal/:date", name: "phone-day", component: PhoneDatePage },
    {
      path: "/journal/:date/questions/:set/:index?",
      name: "phone-question",
      component: PhoneDatePage,
    },
    {
      path: "/journal/calendar",
      name: "phone-calendar",
      component: PhoneCalendarPage,
    },
    // Addresses from before the day was one screen.
    ...["entry", "todos", "bucket", "questions"].map((tab) => ({
      path: `/journal/:date/${tab}`,
      redirect: (to: RouteLocation) => ({
        name: "phone-day",
        params: { date: to.params.date },
      }),
    })),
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
    // Any other address, like an old bookmark's.
    { path: "/:unknown(.*)*", redirect: "/" },
  ],
});

// The server enforces auth on every API call; this only decides which page to
// show. Status loads on the first navigation, after that the auth actions
// keep it current (a sign-in or lock ends in a router push or a page load).
// A failed status load lets the navigation through: App shows the retry screen.
router.beforeEach(async (to) => {
  if (to.name === "phone-day" || to.name === "phone-question") {
    const param = [to.params.date].flat().at(0) ?? "";
    const date = dayFromParam(param, DateTime.now().toISODate(), to.name);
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

    // A /journal page returns there after login.
    const query = to.meta.public === true ? {} : { redirect: to.fullPath };
    return { name: "login", query };
  }
  return to.meta.public === true ? { name: "home" } : true;
});
