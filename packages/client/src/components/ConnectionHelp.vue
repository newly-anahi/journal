<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";

import { useConnection } from "../composables/useConnection";
import { inShell, openTailscale } from "../shell";
import RetryButton from "./RetryButton.vue";

// What to do when the server can't be reached. Tailscale buttons only in the
// Android app: a browser has no way to switch it on.
const { connecting, gaveUp, turnOnTailscale, checkAgain } = useConnection();
</script>

<template>
  <div class="connection-help">
    <Alert>Can't reach your journal</Alert>
    <p v-if="connecting" class="note" role="status">Connecting...</p>
    <p v-else-if="gaveUp" class="note" role="status">
      Still can't reach it. The computer running the journal may be asleep.
    </p>
    <p v-else-if="inShell" class="note">Tailscale may be off.</p>
    <div class="buttons">
      <template v-if="inShell">
        <Button
          variant="accent"
          :disabled="connecting"
          @click="turnOnTailscale"
        >
          Turn on Tailscale
        </Button>
        <Button @click="openTailscale">Open Tailscale</Button>
      </template>
      <RetryButton :disabled="connecting" @click="checkAgain" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.connection-help {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  font-family: var(--font-sans);
  text-align: center;
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
</style>
