// Voice notes the server doesn't have, kept on this device, encrypted with the
// journal's key, until it has them. No failure here stops an upload.
import {
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  type Dek,
} from "@journal/common";

import type { NewRecording } from "./api";
import {
  clearClips,
  deleteClip,
  listClips,
  putClip,
  type StoredClip,
} from "./clipStore";
import { getDek } from "./keyStore";

// How long an upload, and Lock, wait for the store.
const WRITE_WAIT_MS = 1000;
const EMPTY_WAIT_MS = 2000;

/** Where a clip belongs, enough to find its rows after a reload. */
export type ClipPlace = StoredClip["place"];

export type KeptClip = NewRecording & { place: ClipPlace };

// The writes under way, by clip id.
const writes = new Map<string, Promise<void>>();
// Lock ran: nothing more is written before the page loads again.
let isEmptied = false;

const warn = (e: unknown) => console.warn("Voice note store", e);

const within = async (work: Promise<unknown>, ms: number): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise((resolve) => (timer = setTimeout(resolve, ms)));

  await Promise.race([work, limit]);
  clearTimeout(timer);
};

const requireDek = async (): Promise<Dek> => {
  const dek = await getDek();
  if (dek === undefined) throw new Error("Journal is locked");
  return dek;
};

const writeClip = async (clip: KeptClip): Promise<void> => {
  const dek = await requireDek();
  const bytes = new Uint8Array(await clip.blob.arrayBuffer());
  const audio = await encryptBytes(dek, bytes);
  // A question's key holds its wording.
  const place: ClipPlace =
    clip.place.kind === "question"
      ? { kind: "question", key: await encryptText(dek, clip.place.key) }
      : clip.place;
  if (isEmptied) return;

  const { id, mimeType, durationMs, recordedAt } = clip;
  await putClip({ id, mimeType, durationMs, recordedAt, place, audio });
};

export const keepClip = (clip: KeptClip): void => {
  writes.set(clip.id, writeClip(clip).catch(warn));
};

/** Resolves once the clip's write ended, or has taken too long to wait for. */
export const clipWritten = async (id: string): Promise<void> => {
  const write = writes.get(id);
  if (write) await within(write, WRITE_WAIT_MS);
};

export const forgetClip = async (id: string): Promise<void> => {
  // After its write, or the write would bring it back.
  await writes.get(id);
  writes.delete(id);
  await deleteClip(id).catch(warn);
};

const readClip = async (dek: Dek, stored: StoredClip): Promise<KeptClip> => {
  const { id, mimeType, durationMs, recordedAt, audio } = stored;
  const bytes = await decryptBytes(dek, audio);
  const place: ClipPlace =
    stored.place.kind === "question"
      ? { kind: "question", key: await decryptText(dek, stored.place.key) }
      : stored.place;
  const blob = new Blob([bytes], { type: mimeType });

  return { id, blob, mimeType, durationMs, recordedAt, place };
};

/** Every kept clip that can be read, oldest first. One that can't stays stored. */
export const readKeptClips = async (): Promise<KeptClip[]> => {
  try {
    const dek = await requireDek();
    const stored = await listClips();
    const read = await Promise.allSettled(
      stored.map((clip) => readClip(dek, clip)),
    );
    read.forEach((result) => {
      if (result.status === "rejected") warn(result.reason);
    });

    const clips = read.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    return clips.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  } catch (e) {
    warn(e);
    return [];
  }
};

/** Drops every kept clip, for Lock. Never rejects, and gives up after a while. */
export const emptyKeptClips = async (): Promise<void> => {
  isEmptied = true;
  await within(clearClips().catch(warn), EMPTY_WAIT_MS);
};
