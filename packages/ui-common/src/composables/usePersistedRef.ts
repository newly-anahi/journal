import { ref, watchEffect, type Ref } from "vue";

// A ref read from localStorage on init and written back on every change --
// the pattern useTheme needs, generalized so each new persisted preference
// (e.g. AppSidebar's labelBy) doesn't reimplement it.
export function usePersistedRef<T extends string>(
  key: string,
  defaultValue: T,
  isValid: (value: string) => value is T,
): Ref<T> {
  const stored = localStorage.getItem(key);
  const initial = stored !== null && isValid(stored) ? stored : defaultValue;
  const value = ref(initial) as Ref<T>;

  watchEffect(() => {
    localStorage.setItem(key, value.value);
  });

  return value;
}
