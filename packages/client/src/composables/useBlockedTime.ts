import { computed } from "vue";

import { useBlocks } from "./useBlocks";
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
  const { blocks, loaded: blocksLoaded, loadBlocks } = useBlocks();

  const { error: loadError, load } = useLoad();
  const loadMissing = async () => {
    await Promise.all([
      notificationsLoaded.value ? undefined : loadNotifications(),
      blocksLoaded.value ? undefined : loadBlocks(),
    ]);
  };
  const retry = () => load(loadMissing);
  retry();

  const loaded = computed(
    () => notificationsLoaded.value && blocksLoaded.value,
  );
  // Loaded elsewhere meanwhile: the failure is old.
  const error = computed(() => (loaded.value ? null : loadError.value));
  // True once both are in, or one failed.
  const settled = computed(() => loaded.value || error.value !== null);

  return { notifications, blocks, settled, error, retry };
}
