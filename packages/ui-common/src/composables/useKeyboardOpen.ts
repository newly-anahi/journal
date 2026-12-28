import { onScopeDispose, ref } from "vue";

// Shorter than the tallest seen by this much: a keyboard is up.
const KEYBOARD_PX = 150;
const TEXT_BOX =
  'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="password"]';

// Turning the phone changes the width, and what "tallest" means.
// Shared, so one made under a keyboard knows the height without it.
const tallest = new Map<number, number>();

/** Whether a focused text box has the phone's keyboard open. */
export function useKeyboardOpen() {
  const open = ref(false);

  function read() {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const width = Math.round(viewport.width);
    const top = Math.max(tallest.get(width) ?? 0, viewport.height);
    tallest.set(width, top);

    const typing = document.activeElement?.matches(TEXT_BOX) === true;
    open.value = typing && top - viewport.height >= KEYBOARD_PX;
  }

  read();
  window.visualViewport?.addEventListener("resize", read);
  document.addEventListener("focusin", read);
  document.addEventListener("focusout", read);
  onScopeDispose(() => {
    window.visualViewport?.removeEventListener("resize", read);
    document.removeEventListener("focusin", read);
    document.removeEventListener("focusout", read);
  });

  return open;
}
