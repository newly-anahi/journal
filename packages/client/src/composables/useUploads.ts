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

/** The rows one uploads to: an entry's, or a note's. */
type Owner =
  | {
      entryId: string;
      /** Undefined is the entry's journal body. */
      answerId: string | undefined;
    }
  | { noteId: string };

/** Where voice notes and photos go: its name, and the rows they upload to. */
export type Destination = {
  target: string;
  place: KeptPlace;
  locate: () => Promise<Owner>;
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

// ============= A note's =============

// Notes binned and not opened since: a clip that stops after the bin is dropped.
const binned = shallowReactive(new Set<string>());

const noteOf = ({ place }: Pick<Destination, "place">): string | undefined => {
  return place.kind === "note" ? place.id : undefined;
};

/** The notes with a clip the server doesn't have yet. */
export const unsentNoteIds = computed(() => [
  ...new Set([...unsent.values()].flatMap((item) => noteOf(item) ?? [])),
]);

export const isNoteBinned = (noteId: string): boolean => binned.has(noteId);

const isForBinned = (item: Pick<Destination, "place">): boolean => {
  const noteId = noteOf(item);
  return noteId !== undefined && binned.has(noteId);
};

/** Takes clips for the note again. */
export const unbinNote = (noteId: string): void => {
  binned.delete(noteId);
};

/**
 * Drops the note's unsent clips, and any recorded from now on. Returns their
 * uploads under way, to wait for, or undefined if none is.
 */
export const binNoteUploads = (
  noteId: string,
): Promise<unknown> | undefined => {
  binned.add(noteId);
  const dropped = [...unsent.values()].filter(
    (item) => noteOf(item) === noteId,
  );
  const running = dropped.flatMap((item) => sending.get(item.id) ?? []);
  dropped.forEach((item) => discardUnsent(item.id));

  return running.length > 0 ? Promise.all(running) : undefined;
};

// ============= Sending =============

// False when it was deleted while waiting for its turn.
const upload = async (item: Unsent, owner: Owner): Promise<boolean> => {
  if (item.kind === "voice") {
    lastRecording.value =
      "noteId" in owner
        ? await api.recording.uploadToNote(owner.noteId, item)
        : await api.recording.upload(owner.entryId, item, owner.answerId);
    return true;
  }
  // Only a day has photos.
  if (!("entryId" in owner)) throw new Error("A note takes no photo");
  const { entryId } = owner;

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

    const owner = await item.locate();
    if (!(await upload(item, owner))) return;

    if ("entryId" in owner) markHasContent(owner.entryId);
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

/** Keeps a new one on the device and sends it. A binned note's is dropped. */
export const addUpload = (added: Destination & NewUpload): Promise<void> => {
  if (isForBinned(added)) return Promise.resolve();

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

/**
 * Sends every unsent file, and waits for it.
 * Resolves to how many of each are still unsaved.
 */
export const sendAllUnsent = async (): Promise<FileCounts> => {
  await Promise.all([...unsent.values()].map(sendUpload));

  return countFiles([...unsent.values()]);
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

/** Puts those kept from before back as waiting, and sends them. A binned note's is dropped. */
export const restoreUnsent = (kept: Array<Destination & NewUpload>): void => {
  kept.forEach((item) => {
    if (unsent.has(item.id)) return;
    // Binned before the kept ones were read.
    if (isForBinned(item)) {
      discardUnsent(item.id);
      return;
    }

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
