<script setup lang="ts">
import { Alert, Button, Icon } from "@journal/ui-common";
import { Download } from "lucide-vue-next";
import { onBeforeUnmount, ref } from "vue";

import { messageOf } from "../errors";
import {
  downloadEntriesMarkdown,
  downloadExport,
  type ExportRange,
} from "../export";

// A button that saves pages as a file, and says why when it can't.
const props = defineProps<{
  label: string;
  /** A day or a week. Without one, every diary page. */
  range?: ExportRange;
  /** Sends what's typed. Resolves to what still isn't saved, in words. */
  save?: () => Promise<string[]>;
  disabled?: boolean;
}>();

const emit = defineEmits<{ working: [boolean] }>();

const working = ref(false);
const message = ref<string | null>(null);
let closed = false;

onBeforeUnmount(() => {
  closed = true;
});

// Resolves to why there's no file, null when there is one.
async function write(): Promise<string | null> {
  const range = props.range;
  const unsaved = (await props.save?.()) ?? [];
  if (closed) return null;
  if (unsaved.length > 0) {
    return `Not saved: ${unsaved.join(", ")}. Nothing was exported.`;
  }

  if (range === undefined) {
    await downloadEntriesMarkdown();
    return null;
  }
  return (await downloadExport(range)) ? null : "Nothing to export";
}

async function run() {
  if (working.value) return;

  working.value = true;
  emit("working", true);
  message.value = null;
  try {
    message.value = await write();
  } catch (e) {
    message.value = messageOf(e);
  }
  working.value = false;
  emit("working", false);
}
</script>

<template>
  <div class="export-button">
    <div class="line">
      <Button variant="accent" :disabled="disabled || working" @click="run">
        <Icon :icon="Download" :size="18" />
        {{ working ? "Exporting..." : label }}
      </Button>
      <p class="note">Saved as a file anyone can read</p>
    </div>
    <Alert v-if="message !== null">{{ message }}</Alert>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.export-button {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;

  .button {
    min-height: r.$touch-target;
  }
}
.note {
  @include p.note;
  margin: 0;
}
</style>
