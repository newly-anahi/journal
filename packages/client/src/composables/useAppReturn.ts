import { hasOverlay } from "@journal/ui-common";
import { DateTime } from "luxon";
import { onScopeDispose, watch } from "vue";
import { useRouter } from "vue-router";

import { unreachable } from "../connection";
import { useArrived } from "./usePage";
import { useAuth } from "./useAuth";
import { useEvents } from "./useEvents";
import { useBucketList } from "./useBucketList";
import { useEntries } from "./useEntries";
import { useHabits } from "./useHabits";
import { startVisit } from "./useKeptLine";
import { useLessons } from "./useLessons";
import { useNotes } from "./useNotes";
import { isTappedSince } from "./useNotificationTap";
import { useTasks } from "./useTasks";
import { useWeekNotes } from "./useWeekNotes";

// A return this soon after leaving stays on the day being written.
const SHORT_ABSENCE_MS = 30 * 60_000;

// What the screens now open load again on a return.
const refreshes = new Set<() => Promise<unknown>>();

/**
 * Runs `refresh` with each of those loads, until the calling scope ends. On a
 * page standing by, once it arrives.
 */
export function onAppReturn(refresh: () => Promise<unknown>) {
  const arrived = useArrived();
  let isOwed = false;
  const run = async () => {
    if (arrived.value) await refresh();
    else isOwed = true;
  };
  watch(arrived, (isHere) => {
    if (!isHere || !isOwed) return;

    isOwed = false;
    // As a return's: what shows stays.
    refresh().catch(() => {});
  });

  refreshes.add(run);
  onScopeDispose(() => refreshes.delete(run));
}

/** Loads again what the phone shows when the page turns visible or the server answers again, until the calling scope ends. */
export function trackReturns() {
  const router = useRouter();
  const { loadStatus } = useAuth();
  const { reloadEntries } = useEntries();
  const { reloadTasks } = useTasks();
  const { reloadHabits } = useHabits();
  const { reloadBucketList } = useBucketList();
  const { reloadLessons } = useLessons();
  const { reloadWeekNotes } = useWeekNotes();
  const { reloadNotes } = useNotes();
  const { reloadEvents } = useEvents();

  let lastDate = DateTime.now().toISODate();
  let hiddenAt = 0;
  // A long absence ended on a new day, and Today hasn't moved to it.
  let owesMove = false;

  async function refreshAll() {
    await Promise.allSettled([
      // Renews the session's cookie.
      loadStatus(),
      reloadEntries(),
      reloadTasks(),
      reloadHabits(),
      reloadBucketList(),
      reloadLessons(),
      reloadWeekNotes(),
      reloadNotes(),
      reloadEvents(),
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
    if (date !== lastDate && !wasBrief) owesMove = true;
    // A tapped notification says where to be instead.
    if (isTappedSince(hiddenAt)) {
      owesMove = false;
      lastDate = date;
    }
    // Something open keeps its screen: a later return moves.
    if (owesMove && !hasOverlay()) {
      owesMove = false;
      lastDate = date;
      await router.replace({ name: "phone-home" });
    }

    await refreshAll();
    // Once loaded, so a new visit is decided by what's there now.
    if (!wasBrief) startVisit();
  }

  watch(unreachable, (isUnreachable) => {
    if (!isUnreachable) refreshAll();
  });

  document.addEventListener("visibilitychange", onVisibilityChange);
  onScopeDispose(() => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });
}
