<script setup lang="ts">
import { AskDialog, AudioPlayer, PickDialog } from "@journal/ui-common";
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from "vue";

import type { Recording } from "../api";
import type { Transcription } from "../composables/useRecordings";
import { formatClipLength } from "../dates";

// How much of a long text shows until asked for.
const FOLDED_LINES = 3;

// One saved clip as a row. Emits intent, owns no data.
const props = defineProps<{
  recording: Recording;
  playingUrl?: string;
  /** Set while this recording is being transcribed. */
  transcription?: Transcription;
  /** True while any recording is being transcribed. */
  transcribeDisabled?: boolean;
  /** Its audio is being fetched, to play or download. */
  loading?: boolean;
}>();

const emit = defineEmits<{
  play: [];
  download: [];
  remove: [];
  transcribe: [];
  cancel: [];
  removeText: [];
}>();

const length = computed(() => formatClipLength(props.recording.duration_ms));

const status = computed(() => {
  const percent = props.transcription?.percent ?? null;

  const doing =
    percent === null
      ? "Turning into text"
      : `Getting the speech model, ${percent}% (first time only)`;
  // Leaving the screen cancels the run.
  const place = props.recording.note_id === null ? "day" : "note";
  return `${doing}. Stay on this ${place}`;
});

// ============= The text =============

const text = useTemplateRef("text");
const open = ref(false);
// Whether the text takes more lines than show folded.
const long = ref(false);
// Turned into text on this screen: the owner asked to read it.
let asked = false;

watch(
  () => props.transcription !== undefined,
  (running) => {
    if (running) asked = true;
  },
  { immediate: true },
);
watch(
  () => props.recording.transcript,
  (next, previous) => {
    if (asked && previous === null && next !== null) open.value = true;
  },
);

// Its whole height, folded or not.
function measure() {
  const box = text.value;
  if (!box) return;

  const lineHeight = parseFloat(getComputedStyle(box).lineHeight);
  // A pixel spare for rounding.
  long.value = box.scrollHeight > lineHeight * FOLDED_LINES + 1;
}

// A new width or font size changes how many lines there are.
let observer: ResizeObserver | undefined;
function observe() {
  observer?.disconnect();
  if (text.value) observer?.observe(text.value);
}

onMounted(() => {
  observer = new ResizeObserver(measure);
  observe();
});
onBeforeUnmount(() => observer?.disconnect());
watch(text, observe);
// A folded box keeps its size when its text changes.
watch(() => props.recording.transcript, measure, { flush: "post" });

// ============= More =============

const more = ref(false);
// Whether "Delete the voice note?" is open.
const deleting = ref(false);

const actions = computed(() => {
  const removeText = { id: "remove-text", label: "Remove text" };

  return [
    { id: "download", label: "Download" },
    ...(props.recording.transcript === null ? [] : [removeText]),
    { id: "delete", label: "Delete" },
  ];
});

function act(id: string) {
  more.value = false;

  if (id === "download") emit("download");
  else if (id === "remove-text") emit("removeText");
  else deleting.value = true;
}

function remove() {
  deleting.value = false;
  emit("remove");
}
</script>

<template>
  <div class="phone-recording-row">
    <div class="line">
      <button
        type="button"
        class="play"
        :aria-label="`Play the ${length} voice note`"
        @click="emit('play')"
      >
        <span aria-hidden="true">&#9654;</span>
        <span class="length">{{ length }}</span>
      </button>
      <button
        v-if="recording.transcript === null"
        type="button"
        class="link"
        :disabled="transcribeDisabled"
        @click="emit('transcribe')"
      >
        Turn into text
      </button>
      <button
        type="button"
        class="link"
        :aria-label="`More for the ${length} voice note`"
        @click="more = true"
      >
        More
      </button>
    </div>
    <span v-if="loading" class="status" role="status">Loading...</span>
    <AudioPlayer v-if="playingUrl !== undefined" :src="playingUrl" autoplay />
    <div v-if="transcription !== undefined" class="line" data-busy>
      <span class="status" role="status">{{ status }}</span>
      <button type="button" class="link" @click="emit('cancel')">Cancel</button>
    </div>
    <template v-if="recording.transcript !== null">
      <p ref="text" class="transcript" :class="{ folded: !open }">
        {{ recording.transcript }}
      </p>
      <button
        v-if="long"
        type="button"
        class="link"
        :aria-expanded="open"
        @click="open = !open"
      >
        {{ open ? "Show less" : "Show more" }}
      </button>
    </template>
    <PickDialog
      v-if="more"
      :title="`Voice note, ${length}`"
      :options="actions"
      @pick="act"
      @close="more = false"
    />
    <AskDialog
      v-model="deleting"
      :title="`Delete the ${length} voice note?`"
      :message="
        recording.transcript === null
          ? 'The audio will be deleted for good.'
          : 'The audio and its text will be deleted for good.'
      "
      confirm-label="Delete"
      variant="danger"
      @confirm="remove"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.line {
  @include p.row;
}
.play {
  @include p.bare;
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 48px;
  color: var(--color-accent-strong);
}
.length {
  font-variant-numeric: tabular-nums;
}
.link {
  @include p.link;

  &:disabled {
    color: var(--color-text-muted);
  }
}
.status {
  @include p.note;
  flex: 1;
}
.transcript {
  // Not padding: a fourth line would show in it.
  margin: 0 0 0.5rem;
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;

  &.folded {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    overflow: hidden;
  }
}
</style>
