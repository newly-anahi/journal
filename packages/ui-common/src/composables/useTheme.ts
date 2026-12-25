import { watchEffect } from "vue";

import { usePersistedRef } from "./usePersistedRef";

type Theme = "light" | "dark";

function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function isTheme(value: string): value is Theme {
  return value === "light" || value === "dark";
}

// Module-level singleton: one theme for the whole app, no provide/inject needed.
const theme = usePersistedRef<Theme>(
  "journal-theme",
  systemPrefersDark() ? "dark" : "light",
  isTheme,
);

watchEffect(() => {
  document.documentElement.setAttribute("data-theme", theme.value);
});

export function useTheme() {
  function setTheme(value: Theme) {
    theme.value = value;
  }

  function toggleTheme() {
    theme.value = theme.value === "dark" ? "light" : "dark";
  }

  return { theme, setTheme, toggleTheme };
}
