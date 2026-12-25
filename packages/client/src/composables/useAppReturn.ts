import { DateTime } from "luxon";
import { onScopeDispose, watch } from "vue";
import { useRouter } from "vue-router";

import { unreachable } from "../connection";
import { useAuth } from "./useAuth";
import { useBucketList } from "./useBucketList";
import { useEntries } from "./useEntries";
import { useHabits } from "./useHabits";
import { useTasks } from "./useTasks";
import { useWeekNotes } from "./useWeekNotes";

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
  const { reloadNotes } = useWeekNotes();

  let lastDate = DateTime.now().toISODate();
  // Something failed to load on the last return.
  let stale = false;

  async function refreshAll() {
    stale = false;

    const results = await Promise.allSettled([
      // Renews the session's cookie.
      loadStatus(),
      reloadEntries(),
      reloadTasks(),
      reloadHabits(),
      reloadBucketList(),
      reloadNotes(),
      ...[...refreshes].map((refresh) => refresh()),
    ]);

    if (results.some((result) => result.status === "rejected")) stale = true;
  }

  async function onVisibilityChange() {
    if (document.visibilityState !== "visible") return;

    const date = DateTime.now().toISODate();
    if (date !== lastDate) {
      lastDate = date;
      await router.replace({ name: "phone-home" });
    }

    await refreshAll();
  }

  watch(unreachable, (isUnreachable) => {
    if (!isUnreachable && stale) refreshAll();
  });

  document.addEventListener("visibilitychange", onVisibilityChange);
  onScopeDispose(() => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });
}
