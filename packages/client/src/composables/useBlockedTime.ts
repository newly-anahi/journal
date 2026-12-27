import { computed } from "vue";

import { useBlocks } from "./useBlocks";
import { useLoad } from "./useLoad";
import { useNotifications } from "./useNotifications";

/**
 * Both kinds of blocked time, weekly and one-off, loaded if they weren't. A
 * list's error is null once it's in.
 */
export function useBlockedTime() {
  const {
    notifications,
    loaded: notificationsLoaded,
    loadNotifications,
  } = useNotifications();
  const { blocks, loaded: blocksLoaded, loadBlocks } = useBlocks();

  const notificationsLoad = useLoad();
  const blocksLoad = useLoad();
  const retryNotifications = () => notificationsLoad.load(loadNotifications);
  const retryBlocks = () => blocksLoad.load(loadBlocks);
  if (!notificationsLoaded.value) retryNotifications();
  if (!blocksLoaded.value) retryBlocks();

  // Loaded elsewhere meanwhile: the failure is old.
  const notificationsError = computed(() =>
    notificationsLoaded.value ? null : notificationsLoad.error.value,
  );
  const blocksError = computed(() =>
    blocksLoaded.value ? null : blocksLoad.error.value,
  );
  // True once each list is in or failed.
  const settled = computed(
    () =>
      (notificationsLoaded.value || notificationsError.value !== null) &&
      (blocksLoaded.value || blocksError.value !== null),
  );

  return {
    notifications,
    blocks,
    settled,
    notificationsError,
    blocksError,
    retryNotifications,
    retryBlocks,
  };
}
