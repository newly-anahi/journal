<script setup lang="ts">
import { Alert, Button, TextInput } from "@journal/ui-common";
import { ref } from "vue";
import { useRouter } from "vue-router";

import AuthCard from "../components/AuthCard.vue";
import { useAuth } from "../composables/useAuth";
import { messageOf } from "../errors";

const MIN_PASSPHRASE_LENGTH = 12;

const router = useRouter();
const { setup } = useAuth();

const passphrase = ref("");
const confirmation = ref("");
const error = ref<string | null>(null);
const submitting = ref(false);

function validate(): string | null {
  if (passphrase.value.length < MIN_PASSPHRASE_LENGTH) {
    return `Use at least ${MIN_PASSPHRASE_LENGTH} characters.`;
  }
  if (passphrase.value !== confirmation.value) {
    return "The passphrases don't match.";
  }
  return null;
}

async function submit() {
  if (submitting.value) return;

  error.value = validate();
  if (error.value !== null) return;

  submitting.value = true;
  try {
    await setup(passphrase.value);
    await router.replace({ name: "home" });
  } catch (e) {
    error.value = messageOf(e);
    submitting.value = false;
  }
}
</script>

<template>
  <AuthCard title="Set up your journal">
    <p class="warning">
      This passphrase encrypts your journal. If you lose it, your journal is
      unrecoverable: there is no reset.
    </p>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <TextInput
      v-model="passphrase"
      type="password"
      placeholder="Passphrase"
      autocomplete="new-password"
    />
    <TextInput
      v-model="confirmation"
      type="password"
      placeholder="Confirm passphrase"
      autocomplete="new-password"
      @keyup.enter="submit"
    />
    <p class="warning">
      Use a long phrase of several random words: it's the only thing protecting
      the diary if someone copies the database.
    </p>
    <Button variant="accent" :disabled="submitting" @click="submit">
      {{ submitting ? "Setting up..." : "Create journal" }}
    </Button>
  </AuthCard>
</template>

<style scoped lang="scss">
.warning {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
