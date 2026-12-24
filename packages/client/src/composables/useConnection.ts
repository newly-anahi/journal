import { ref, watch } from "vue";

import { api } from "../api";
import { unreachable } from "../connection";
import { connectTailscale } from "../shell";

const CHECK_INTERVAL_MS = 2000;
const GIVE_UP_MS = 30_000;

// Module-level singleton: every reader shares one connection attempt.
const connecting = ref(false);
// The last attempt ended without an answer from the server.
const gaveUp = ref(false);

const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

const answers = async (): Promise<boolean> => {
  try {
    await api.health();
    return true;
  } catch {
    return false;
  }
};

const answersInTime = async (): Promise<boolean> => {
  const deadline = Date.now() + GIVE_UP_MS;

  while (Date.now() < deadline) {
    await sleep(CHECK_INTERVAL_MS);
    if (await answers()) return true;
  }

  return false;
};

async function attemptToReach(reach: () => Promise<boolean>) {
  if (connecting.value) return;

  connecting.value = true;
  gaveUp.value = false;
  const reached = await reach();
  gaveUp.value = !reached;
  connecting.value = false;
}

/** Asks the Android shell to connect Tailscale, then waits for the server to answer. */
function turnOnTailscale() {
  return attemptToReach(async () => {
    // An APK without the plugin rejects. Tailscale can still be switched on by hand.
    await connectTailscale().catch(() => {});
    return answersInTime();
  });
}

function checkAgain() {
  return attemptToReach(answers);
}

// Tailscale may have been switched on by hand while the app was away.
function checkOnReturn() {
  if (document.visibilityState === "visible") answers();
}

watch(unreachable, (isUnreachable) => {
  if (isUnreachable) {
    document.addEventListener("visibilitychange", checkOnReturn);
  } else {
    document.removeEventListener("visibilitychange", checkOnReturn);
    gaveUp.value = false;
  }
});

export function useConnection() {
  return { unreachable, connecting, gaveUp, turnOnTailscale, checkAgain };
}
