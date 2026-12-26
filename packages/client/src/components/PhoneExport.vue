<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { onBeforeUnmount, ref } from "vue";

import { messageOf } from "../errors";
import { downloadExport, type ExportRange } from "../export";

// A button that saves a day or a week as a file, and says why when it can't.
const props = defineProps<{
  label: string;
  range: ExportRange;
  /** Sends what's typed. Resolves to what still isn't saved, in words. */
  save: () => Promise<string[]>;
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
  const unsaved = await props.save();
  if (closed) return null;
  if (unsaved.length > 0) {
    return `Not saved: ${unsaved.join(", ")}. Nothing was exported.`;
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
  <div class="phone-export">
    <Button :disabled="disabled || working" @click="run">
      {{ working ? "Exporting..." : label }}
    </Button>
    <p class="note">Saved as a file anyone can read</p>
    <Alert v-if="message !== null">{{ message }}</Alert>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.phone-export {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.75rem;

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }
}
.note {
  @include p.note;
  margin: 0;
  text-align: center;
}
</style>
