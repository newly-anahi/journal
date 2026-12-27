<script setup lang="ts">
import { Alert, Button, Icon } from "@journal/ui-common";
import { Download } from "lucide-vue-next";
import { onBeforeUnmount, ref } from "vue";

import { messageOf } from "../errors";
import { downloadExport, type ExportRange } from "../export";

// A button that saves pages as a file, and says why when it can't.
const props = defineProps<{
  label: string;
  /** Null turns the button off. */
  range: ExportRange | null;
  /** Sends what's typed. Resolves to what still isn't saved, in words. */
  save: () => Promise<string[]>;
}>();

const working = ref(false);
const message = ref<string | null>(null);
let closed = false;

onBeforeUnmount(() => {
  closed = true;
});

// Resolves to why there's no file, null when there is one.
async function write(range: ExportRange): Promise<string | null> {
  const unsaved = await props.save();
  if (closed) return null;
  if (unsaved.length > 0) {
    return `Not saved: ${unsaved.join(", ")}. Nothing was exported.`;
  }

  return (await downloadExport(range)) ? null : "Nothing to export";
}

async function run() {
  if (working.value || props.range === null) return;

  working.value = true;
  message.value = null;
  try {
    message.value = await write(props.range);
  } catch (e) {
    message.value = messageOf(e);
  }
  working.value = false;
}
</script>

<template>
  <div class="export-button">
    <div class="line">
      <Button
        variant="accent"
        :disabled="working || range === null"
        @click="run"
      >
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
  align-items: center;
  gap: 0.75rem;

  .button {
    flex-shrink: 0;
    min-height: r.$touch-target;
  }
}
.note {
  @include p.note;
  min-width: 0;
  margin: 0;
}
</style>
