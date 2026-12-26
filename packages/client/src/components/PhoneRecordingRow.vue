<script setup lang="ts">
import {
  AudioPlayer,
  Button,
  Confirm,
  Icon,
  ListRow,
  Modal,
  Section,
} from "@journal/ui-common";
import { Download, Eraser, Trash2 } from "lucide-vue-next";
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
      ? "Transcribing…"
      : `Getting the speech model, ${percent}% (first time only)`;
  // Leaving the day cancels the run.
  return `${doing}. Stay on this day`;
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

function download() {
  more.value = false;
  emit("download");
}

function removeText() {
  more.value = false;
  emit("removeText");
}

function remove() {
  more.value = false;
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
    <div v-if="transcription !== undefined" class="line">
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
    <Modal v-model="more">
      <div class="phone-recording-actions">
        <Section>
          <ListRow opens @open="download">
            <span class="action"><Icon :icon="Download" /> Download</span>
          </ListRow>
          <ListRow
            v-if="recording.transcript !== null"
            opens
            @open="removeText"
          >
            <span class="action"><Icon :icon="Eraser" /> Remove text</span>
          </ListRow>
          <Confirm
            title="Delete this recording?"
            :message="
              recording.transcript === null
                ? 'The audio will be deleted for good.'
                : 'The audio and its text will be deleted for good.'
            "
            confirm-label="Delete"
            variant="danger"
          >
            <ListRow opens @open="remove">
              <span class="action delete">
                <Icon :icon="Trash2" /> Delete
              </span>
            </ListRow>
          </Confirm>
        </Section>
        <div class="foot">
          <Button @click="more = false">Cancel</Button>
        </div>
      </div>
    </Modal>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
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
.phone-recording-actions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.action {
  display: flex;
  align-items: center;
  gap: 0.75rem;

  &.delete {
    color: var(--color-danger);
  }
}
.foot {
  display: flex;
  justify-content: flex-end;

  .button {
    min-height: r.$touch-target;
  }
}
</style>
