<script setup lang="ts">
import { Mic, Square } from "lucide-vue-next";
import { onBeforeUnmount, ref } from "vue";

import Alert from "./Alert.vue";
import Button from "./Button.vue";
import Icon from "./Icon.vue";

// Records from the microphone and hands the finished clip to `save`. Knows
// nothing about where the clip goes.
const props = defineProps<{
  // A function, not an emit: Vue drops an emit from an unmounted component.
  save: (blob: Blob, mimeType: string, durationMs: number) => unknown;
  // Every true is followed by a false.
  recordingChanged?: (isRecording: boolean) => void;
}>();

// Preference order. iOS Safari can't record webm, so it falls to audio/mp4;
// a browser supporting none of them gets MediaRecorder's own default.
const PREFERRED_MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4"];
const TICK_MS = 250;

const starting = ref(false);
const recording = ref(false);
const elapsedMs = ref(0);
const error = ref<string | null>(null);

let recorder: MediaRecorder | undefined;
let stream: MediaStream | undefined;
let chunks: Blob[] = [];
let startedAt = 0;
let stopAsked = false;
// Resolves once the running clip is handed to `save`.
let handedOver = Promise.resolve();
let timer: ReturnType<typeof setInterval> | undefined;

function pickMimeType(): string | undefined {
  return PREFERRED_MIME_TYPES.find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function releaseMicrophone() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  clearInterval(timer);
  timer = undefined;
}

function describeFailure(e: unknown): string {
  if (e instanceof DOMException && e.name === "NotAllowedError") {
    // Said in the Android app too, which has no browser.
    return "Journal can't use the microphone. Allow it in your phone's settings for this app, or in your browser's site settings, then try again.";
  }
  if (e instanceof DOMException && e.name === "NotFoundError") {
    return "No microphone was found.";
  }
  return e instanceof Error ? e.message : String(e);
}

async function start() {
  error.value = null;

  if (
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  ) {
    error.value = "This browser can't record audio.";
    return;
  }

  stopAsked = false;
  starting.value = true;

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (stopAsked) {
      releaseMicrophone();
      return;
    }

    recorder = new MediaRecorder(stream, { mimeType: pickMimeType() });
  } catch (e) {
    releaseMicrophone();
    error.value = describeFailure(e);
    return;
  } finally {
    starting.value = false;
  }

  const active = recorder;
  chunks = [];
  active.ondataavailable = (event) => chunks.push(event.data);
  active.onstop = () => {
    const durationMs = performance.now() - startedAt;
    const mimeType = active.mimeType || chunks[0]?.type || "";
    const blob = new Blob(chunks, { type: mimeType });
    releaseMicrophone();
    recording.value = false;
    props.recordingChanged?.(false);
    props.save(blob, mimeType, durationMs);
  };

  startedAt = performance.now();
  elapsedMs.value = 0;
  timer = setInterval(() => {
    elapsedMs.value = performance.now() - startedAt;
  }, TICK_MS);
  active.start();
  // Heard after `onstop`, which saves.
  handedOver = new Promise((resolve) => {
    active.addEventListener("stop", () => resolve(), { once: true });
  });
  recording.value = true;
  props.recordingChanged?.(true);
}

/** Resolves once a clip being recorded is handed to `save`. */
function stop(): Promise<void> {
  if (starting.value) stopAsked = true;
  else if (recorder && recorder.state !== "inactive") recorder.stop();

  return handedOver;
}

// Leaving mid-recording saves the clip: onstop still runs after unmount.
onBeforeUnmount(stop);

// A page load mid-recording, like Lock's, never reaches onstop.
function endOnPageHide() {
  if (recording.value) props.recordingChanged?.(false);
}

window.addEventListener("pagehide", endOnPageHide);
onBeforeUnmount(() => window.removeEventListener("pagehide", endOnPageHide));

defineExpose({ stop });
</script>

<template>
  <div class="audio-recorder">
    <div class="audio-recorder-controls">
      <Button v-if="!recording" :disabled="starting" @click="start">
        <Icon :icon="Mic" :size="14" />
        Record
      </Button>
      <Button v-else variant="danger" @click="stop">
        <Icon :icon="Square" :size="14" />
        Stop
      </Button>
      <span v-if="recording" class="audio-recorder-elapsed">
        {{ formatElapsed(elapsedMs) }}
      </span>
    </div>
    <Alert v-if="error">{{ error }}</Alert>
  </div>
</template>

<style scoped lang="scss">
.audio-recorder {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.audio-recorder-controls {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.audio-recorder-elapsed {
  font-family: var(--font-sans);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}
</style>
