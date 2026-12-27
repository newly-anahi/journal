import { onScopeDispose, watch } from "vue";

/** Calls `done` once: when `isReady` turns true, or after `ms` without. */
export function useBoundedWait(
  isReady: () => boolean,
  ms: number,
  done: () => void,
) {
  let isDone = false;
  const finish = () => {
    if (isDone) return;

    isDone = true;
    clearTimeout(timer);
    done();
  };
  const timer = setTimeout(finish, ms);
  onScopeDispose(() => clearTimeout(timer));

  watch(
    isReady,
    (ready) => {
      if (ready) finish();
    },
    { immediate: true },
  );
}
