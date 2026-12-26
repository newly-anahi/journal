import { hasOverlay } from "@journal/ui-common";
import { DateTime } from "luxon";
import { onScopeDispose, watch } from "vue";
import { useRouter } from "vue-router";

import { unreachable } from "../connection";
import { useAuth } from "./useAuth";
import { useBucketList } from "./useBucketList";
import { useEntries } from "./useEntries";
import { useHabits } from "./useHabits";
import { useLessons } from "./useLessons";
import { useTasks } from "./useTasks";
import { useWeekNotes } from "./useWeekNotes";

// A return this soon after leaving stays on the day being written.
const SHORT_ABSENCE_MS = 30 * 60_000;

// What the screens now open load again on a return.
const refreshes = new Set<() => Promise<unknown>>();

/** Runs `refresh` with each return to the app, until the calling scope ends. */
export function onAppReturn(refresh: () => Promise<unknown>) {
  refreshes.add(refresh);
  onScopeDispose(() => refreshes.delete(refresh));
}

/** Loads again what the phone shows each time the page turns visible, until the calling scope ends. */
export function trackReturns() {
  const router = useRouter();
  const { loadStatus } = useAuth();
  const { reloadEntries } = useEntries();
  const { reloadTasks } = useTasks();
  const { reloadHabits } = useHabits();
  const { reloadBucketList } = useBucketList();
  const { reloadLessons } = useLessons();
  const { reloadNotes } = useWeekNotes();

  let lastDate = DateTime.now().toISODate();
  let hiddenAt = 0;

  async function refreshAll() {
    await Promise.allSettled([
      // Renews the session's cookie.
      loadStatus(),
      reloadEntries(),
      reloadTasks(),
      reloadHabits(),
      reloadBucketList(),
      reloadLessons(),
      reloadNotes(),
      ...[...refreshes].map((refresh) => refresh()),
    ]);
  }

  async function onVisibilityChange() {
    if (document.visibilityState !== "visible") {
      hiddenAt = Date.now();
      return;
    }

    const date = DateTime.now().toISODate();
    const wasBrief = Date.now() - hiddenAt < SHORT_ABSENCE_MS;
    // Something open keeps its screen: a later return moves.
    if (date !== lastDate && !hasOverlay() && !wasBrief) {
      lastDate = date;
      await router.replace({ name: "phone-home" });
    }

    await refreshAll();
  }

  watch(unreachable, (isUnreachable) => {
    if (!isUnreachable) refreshAll();
  });

  document.addEventListener("visibilitychange", onVisibilityChange);
  onScopeDispose(() => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });
}
