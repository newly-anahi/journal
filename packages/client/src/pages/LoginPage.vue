<script setup lang="ts">
import { Alert, Button, TextInput } from "@journal/ui-common";
import { onMounted, ref, useTemplateRef } from "vue";
import { useRoute, useRouter } from "vue-router";

import AuthCard from "../components/AuthCard.vue";
import { useAuth } from "../composables/useAuth";
import { messageOf } from "../errors";

const route = useRoute();
const router = useRouter();
const { login } = useAuth();

const passphrase = ref("");
const error = ref<string | null>(null);
const submitting = ref(false);

const box = useTemplateRef("box");
onMounted(() => box.value?.$el.focus());

// Only a /journal path is honored, so a crafted link can't send the user elsewhere.
function returnPath(): string | undefined {
  const redirect = [route.query.redirect].flat().at(0);
  if (typeof redirect !== "string") return undefined;

  const isPhonePath =
    redirect === "/journal" || redirect.startsWith("/journal/");
  return isPhonePath ? redirect : undefined;
}

async function submit() {
  if (submitting.value || passphrase.value === "") return;

  error.value = null;
  submitting.value = true;
  try {
    await login(passphrase.value);
    await router.replace(returnPath() ?? { name: "home" });
  } catch (e) {
    error.value = messageOf(e);
    submitting.value = false;
  }
}
</script>

<template>
  <AuthCard title="Unlock your journal">
    <Alert v-if="error !== null">{{ error }}</Alert>
    <TextInput
      ref="box"
      v-model="passphrase"
      type="password"
      placeholder="Passphrase"
      autocomplete="current-password"
      @keyup.enter="submit"
    />
    <Button variant="accent" :disabled="submitting" @click="submit">
      {{ submitting ? "Unlocking..." : "Unlock" }}
    </Button>
  </AuthCard>
</template>
