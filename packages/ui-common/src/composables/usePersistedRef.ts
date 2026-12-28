import { ref, watchEffect, type Ref } from "vue";

// A ref read from localStorage on init and written back on every change --
// the pattern useTheme needs, generalized so each new persisted preference
// doesn't reimplement it.
export function usePersistedRef<T extends string>(
  key: string,
  defaultValue: T,
  isValid: (value: string) => value is T,
): Ref<T> {
  // A device with its storage blocked or full keeps nothing, without a word.
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(key);
  } catch {
    // The default stands.
  }
  const initial = stored !== null && isValid(stored) ? stored : defaultValue;
  const value = ref(initial) as Ref<T>;

  watchEffect(() => {
    const next = value.value;
    try {
      localStorage.setItem(key, next);
    } catch {
      // Kept until the page goes.
    }
  });

  return value;
}
