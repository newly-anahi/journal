import { computed } from "vue";

import { useEvents } from "./useEvents";
import { useLoad } from "./useLoad";
import { useNotifications } from "./useNotifications";

/**
 * Both kinds of blocked time, weekly and one-off, loaded if they weren't. The
 * error is null once both are in.
 */
export function useBlockedTime() {
  const {
    notifications,
    loaded: notificationsLoaded,
    loadNotifications,
  } = useNotifications();
  const {
    events: journalEvents,
    loaded: eventsLoaded,
    loadEvents,
  } = useEvents();

  const { error: loadError, load } = useLoad();
  const loadMissing = async () => {
    await Promise.all([
      notificationsLoaded.value ? undefined : loadNotifications(),
      eventsLoaded.value ? undefined : loadEvents(),
    ]);
  };
  const retry = () => load(loadMissing);
  retry();

  const loaded = computed(
    () => notificationsLoaded.value && eventsLoaded.value,
  );
  // Loaded elsewhere meanwhile: the failure is old.
  const error = computed(() => (loaded.value ? null : loadError.value));
  // True once both are in, or one failed.
  const settled = computed(() => loaded.value || error.value !== null);

  return { notifications, journalEvents, settled, error, retry };
}
