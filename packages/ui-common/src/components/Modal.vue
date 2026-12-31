<script setup lang="ts">
import { onUnmounted, watch } from "vue";

import { addOverlay, hasOverlay } from "../overlays";

const open = defineModel<boolean>({ required: true });
defineProps<{
  /** The dialog's heading, and its accessible name. */
  title?: string;
  /** It fills the screen: its content does its own scrolling. */
  sheet?: boolean;
  /**
   * The entire screen, under the phone's bars too, its content drawing all of
   * it. The title is then only the dialog's spoken name.
   */
  fullScreen?: boolean;
}>();

// Set while the modal is open.
let overlay: ReturnType<typeof addOverlay> | undefined;
let opener: HTMLElement | null = null;

function close() {
  open.value = false;
}

// Escape closes only what's on top.
function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && overlay?.isTop()) close();
}

function show() {
  opener = document.activeElement as HTMLElement | null;
  overlay = addOverlay(close);
  document.body.style.overflow = "hidden";
  window.addEventListener("keydown", onKeydown);
}

function hide() {
  if (!overlay) return;

  overlay.remove();
  overlay = undefined;
  // A dialog under this one keeps the page still.
  if (!hasOverlay()) document.body.style.overflow = "";
  window.removeEventListener("keydown", onKeydown);
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}

// Listener + body scroll lock only exist while the modal is actually open.
watch(open, (isOpen) => (isOpen ? show() : hide()), { immediate: true });

onUnmounted(hide);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="modal-backdrop"
      :class="{ sheet, 'full-screen': fullScreen }"
      @click.self="open = false"
    >
      <div
        class="modal-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
      >
        <h2 v-if="title !== undefined && !fullScreen" class="modal-title">
          {{ title }}
        </h2>
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.modal-backdrop {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  // Clear of the phone's bars and its Back and home buttons.
  padding: calc(env(safe-area-inset-top) + 3rem) 1rem
    calc(env(safe-area-inset-bottom) + 3rem);
  background: rgb(0 0 0 / 0.4);
  z-index: 100;

  .modal-panel {
    width: 100%;
    max-width: 420px;
    max-height: 100%;
    overflow-y: auto;
    box-sizing: border-box;
    padding: 1.5rem;
    background: var(--color-surface-raised);
    border: 1px solid var(--color-border-soft);
    border-radius: var(--radius-md);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.25);
    font-family: var(--font-sans);
  }
}
.modal-title {
  margin: 0 0 0.5rem;
  font-family: var(--font-serif);
  font-size: 1.15rem;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
// The panel covers the status bar's room too, so nothing shows above it.
.modal-backdrop.sheet {
  padding: 0;

  .modal-panel {
    display: flex;
    flex-direction: column;
    // Past a phone's width the backdrop shows beside it.
    max-width: 30rem;
    height: 100%;
    overflow: hidden;
    padding: env(safe-area-inset-top) 0 0;
    background: var(--color-bg);
    border: none;
    border-radius: 0;
  }

  // As the app's top bar.
  .modal-title {
    display: flex;
    flex: none;
    align-items: center;
    min-height: 52px;
    margin: 0;
    padding: 0.25rem 1rem 0;
    font-family: var(--font-sans);
    font-size: 1.0625rem;
    font-weight: 600;
  }
}
.modal-backdrop.full-screen {
  padding: 0;

  .modal-panel {
    display: flex;
    flex-direction: column;
    max-width: none;
    height: 100%;
    overflow: hidden;
    padding: 0;
    background: var(--color-bg);
    border: none;
    border-radius: 0;
  }
}
</style>
