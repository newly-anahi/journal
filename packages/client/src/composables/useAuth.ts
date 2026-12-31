import {
  deriveKeys,
  generateDek,
  generateSalt,
  unwrapDek,
  wrapDek,
  type DerivedKeys,
} from "@journal/common";
import { computed, ref } from "vue";

import { api, type AuthStatus } from "../api";
import { emptyKeptUploads } from "../keptUploads";
import { clearDek, getDek, setDek } from "../keyStore";
import { forgetMemory } from "../memory";
import { clearWidgetCopy, hideListed, removeWidgetCopy } from "../shell";

// Module-level singleton: every reader shares one auth state.
const status = ref<AuthStatus | null>(null);
// Why the first status load failed; the app shows a retry screen instead of a page.
const statusError = ref<string | null>(null);
const hasKey = ref(false);

// Signed in on the server and holding the DEK on this device.
const unlocked = computed(
  () => status.value?.signedIn === true && hasKey.value,
);

async function loadStatus() {
  status.value = await api.auth.status();
  hasKey.value = (await getDek()) !== undefined;

  // A session that ran out, or no key. Not waited for: login mustn't.
  if (!unlocked.value) void clearWidgetCopy();
}

async function signIn(keys: DerivedKeys) {
  const wrappedDek = await api.auth.login(keys.authKey);
  if (wrappedDek === null) throw new Error("Wrong passphrase");

  const dek = await unwrapDek(wrappedDek, keys.wrapKey);
  await setDek(dek);
  await loadStatus();
}

async function login(passphrase: string) {
  const salt = await api.auth.salt();
  const keys = await deriveKeys(passphrase, salt);
  await signIn(keys);
}

// Setup then signs in with the same derived keys, so the passphrase is
// stretched once, not twice.
async function setup(passphrase: string) {
  const salt = generateSalt();
  const keys = await deriveKeys(passphrase, salt);
  const dek = await generateDek();
  const wrappedDek = await wrapDek(dek, keys.wrapKey);

  await api.auth.setup({ salt, authKey: keys.authKey, wrappedDek });
  await signIn(keys);
}

// The page load always happens, even offline: it drops every decrypted value
// held in memory, so a failed logout must not skip it.
async function lock() {
  forgetMemory();
  // Before the page load, which would cut it short.
  await emptyKeptUploads();
  await clearDek();
  // Todo and habit names are for whoever is unlocked.
  await removeWidgetCopy();
  await hideListed();

  try {
    await api.auth.logout();
  } finally {
    window.location.assign("/login");
  }
}

export function useAuth() {
  return { status, statusError, unlocked, loadStatus, login, setup, lock };
}
