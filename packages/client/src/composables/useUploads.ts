import { computed, shallowReactive, shallowRef, watch } from "vue";

import {
  api,
  type NewPhoto,
  type NewRecording,
  type Photo,
  type Recording,
} from "../api";
import { unreachable, UNREACHABLE_MESSAGE } from "../connection";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import {
  forgetUpload,
  keepUpload,
  madeAt,
  uploadWritten,
  type KeptPlace,
  type NewUpload,
} from "../keptUploads";
import type { FileCounts } from "../unsaved";
import { markHasContent } from "./useEntries";

/** Where voice notes and photos go: its name, and the rows they upload to. */
export type Destination = {
  target: string;
  place: KeptPlace;
  /** An undefined `answerId` is the entry's journal body. */
  locate: () => Promise<{ entryId: string; answerId: string | undefined }>;
};

type SendState = {
  /** Why the last upload failed, null while one is running. */
  error: string | null;
  /** Whether the upload running follows a failed one. */
  resending: boolean;
  /** Whether the server said its page or question isn't there. */
  gone: boolean;
};

/** A voice note the server doesn't have yet. */
export type UnsentRecording = Destination &
  SendState &
  NewRecording & { kind: "voice" };

/** A photo the server doesn't have yet. */
export type UnsentPhoto = Destination &
  SendState &
  NewPhoto & { kind: "photo" };

export type Unsent = UnsentRecording | UnsentPhoto;

// Every entry's, by id, so leaving the entry doesn't drop one.
const unsent = shallowReactive(new Map<string, Unsent>());
// The latest of each kind uploaded, for the entries on screen.
export const lastRecording = shallowRef<Recording>();
export const lastPhoto = shallowRef<Photo>();

// Each is encrypted whole in memory.
const photoUploads = createKeyedQueue();
// How many are in that queue, the one running included.
let photosInLine = 0;

// False when it was deleted while waiting for its turn.
const upload = async (
  item: Unsent,
  entryId: string,
  answerId: string | undefined,
): Promise<boolean> => {
  if (item.kind === "voice") {
    lastRecording.value = await api.recording.upload(entryId, item, answerId);
    return true;
  }

  const hasWaited = photosInLine > 0;
  photosInLine += 1;
  let isSent = false;
  try {
    await photoUploads("photos", async () => {
      if (!unsent.has(item.id)) return;
      // Else each would wait out its own time limit.
      if (hasWaited && unreachable.value) {
        throw new Error(UNREACHABLE_MESSAGE);
      }

      lastPhoto.value = await api.photo.upload(entryId, item);
      isSent = true;
    });
  } finally {
    photosInLine -= 1;
  }
  return isSent;
};

const attempt = async (item: Unsent): Promise<void> => {
  unsent.set(item.id, {
    ...item,
    error: null,
    // One marked by a round has no error left.
    resending: item.resending || item.error !== null,
  });

  try {
    // Stored first, so closing the app mid-upload doesn't lose it.
    await uploadWritten(item.id);
    if (!unsent.has(item.id)) return;

    const { entryId, answerId } = await item.locate();
    if (!(await upload(item, entryId, answerId))) return;

    markHasContent(entryId);
    unsent.delete(item.id);
    forgetUpload(item.id);
  } catch (e) {
    // Discarded meanwhile: nothing to bring back.
    if (unsent.has(item.id)) {
      const status = e instanceof Error && "status" in e ? e.status : undefined;
      const gone = status === 404 || status === 409;
      unsent.set(item.id, { ...item, error: messageOf(e), gone });
    }
  }
};

// The uploads running, by id.
const sending = new Map<string, Promise<void>>();

export const sendUpload = (item: Unsent): Promise<void> => {
  const running = sending.get(item.id);
  if (running) return running;

  const sent = attempt(item).finally(() => sending.delete(item.id));
  sending.set(item.id, sent);
  return sent;
};

/** Keeps a new one on the device and sends it. */
export const addUpload = (added: Destination & NewUpload): Promise<void> => {
  const item = { ...added, error: null, resending: false, gone: false };
  keepUpload(item);

  return sendUpload(item);
};

export const discardUnsent = (id: string): void => {
  unsent.delete(id);
  forgetUpload(id);
};

export const countFiles = (items: Unsent[]): FileCounts => {
  const notes = items.filter((item) => item.kind === "voice").length;

  return { notes, photos: items.length - notes };
};

const unsentUnder = (prefix: string): Unsent[] => {
  return [...unsent.values()].filter((item) => item.target.startsWith(prefix));
};

/**
 * Sends everything waiting whose target starts with `prefix`, and waits for it.
 * Resolves to how many of each are still unsaved.
 */
export const sendUnsentOf = async (prefix: string): Promise<FileCounts> => {
  await Promise.all(unsentUnder(prefix).map(sendUpload));

  return countFiles(unsentUnder(prefix));
};

// Failed or still being sent, of every entry.
export const unsentUploads = computed(() => [...unsent.values()]);

// Those whose last upload failed.
const failed = computed(() =>
  unsentUploads.value.filter((item) => item.error !== null),
);

// Together: each leaves `failed` at once, so a second tap can't send it again.
const retryFailed = async (): Promise<void> => {
  await Promise.all(failed.value.map(sendUpload));
};

// Failed ones being sent again.
const resending = computed(() =>
  unsentUploads.value.filter((item) => item.error === null && item.resending),
);

// Once the server is reachable: one at a time, in the order made.
// Voice notes first: a photo is still in the gallery too.
const resendFailed = async (): Promise<void> => {
  // "voice" sorts after "photo", so b goes first.
  const inOrder = [...failed.value].sort(
    (a, b) =>
      b.kind.localeCompare(a.kind) || madeAt(a).localeCompare(madeAt(b)),
  );

  // Those waiting their turn are on their way too.
  inOrder.forEach((item) => {
    unsent.set(item.id, { ...item, error: null, resending: true });
  });

  for (const { id } of inOrder) {
    // Deleted while an earlier one was going out: not in the map.
    const item = unsent.get(id);
    if (item) await sendUpload(item);
  }
};

// A round asked for during another waits for it.
const resendRounds = createKeyedQueue();

watch(unreachable, (isUnreachable) => {
  if (!isUnreachable) resendRounds("failed", resendFailed);
});

/** Puts those kept from before back as waiting, and sends them. */
export const restoreUnsent = (kept: Array<Destination & NewUpload>): void => {
  kept.forEach((item) => {
    if (unsent.has(item.id)) return;

    const error = "Waiting to be sent";
    unsent.set(item.id, { ...item, error, resending: false, gone: false });
  });

  resendRounds("failed", resendFailed);
};

// Ones no screen may show any more.
const gone = computed(() => unsentUploads.value.filter((item) => item.gone));

const unsentCounts = computed(() => countFiles(unsentUploads.value));

export function useUnsent() {
  return {
    failed,
    resending,
    gone,
    unsentCounts,
    retryFailed,
    sendUpload,
    discardUnsent,
  };
}
