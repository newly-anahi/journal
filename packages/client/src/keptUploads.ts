// Voice notes and photos the server doesn't have, kept on this device, encrypted
// with the journal's key, until it has them. No failure here stops an upload.
import {
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  type Dek,
} from "@journal/common";

import type { NewPhoto, NewRecording } from "./api";
import { getDek } from "./keyStore";
import {
  clearUploads,
  deleteUpload,
  listUploads,
  putUpload,
  type StoredUpload,
} from "./uploadStore";

// How long an upload, and Lock, wait for the store.
const WRITE_WAIT_MS = 1000;
const EMPTY_WAIT_MS = 2000;

/** Where one belongs, enough to find its rows after a reload. */
export type KeptPlace = StoredUpload["place"];

/** A voice note or a photo the server doesn't have yet. */
export type NewUpload =
  (NewRecording & { kind: "voice" }) | (NewPhoto & { kind: "photo" });

export type KeptUpload = NewUpload & { place: KeptPlace };

// The writes under way, by id.
const writes = new Map<string, Promise<void>>();
// Lock ran: nothing more is written before the page loads again.
let isEmptied = false;

const warn = (e: unknown) => console.warn("Upload store", e);

/** When it was recorded or picked. */
export const madeAt = (upload: NewUpload): string => {
  return upload.kind === "voice" ? upload.recordedAt : upload.pickedAt;
};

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

const toStored = async (
  dek: Dek,
  upload: KeptUpload,
): Promise<StoredUpload> => {
  const { id } = upload;
  const bytes = new Uint8Array(await upload.blob.arrayBuffer());
  const encrypted = await encryptBytes(dek, bytes);
  // A question's key holds its wording.
  const place: KeptPlace =
    upload.place.kind === "question"
      ? { kind: "question", key: await encryptText(dek, upload.place.key) }
      : upload.place;

  if (upload.kind === "photo") {
    const { kind, pickedAt } = upload;
    return { kind, id, pickedAt, place, image: encrypted };
  }

  const { kind, mimeType, durationMs, recordedAt } = upload;
  return {
    kind,
    id,
    mimeType,
    durationMs,
    recordedAt,
    place,
    audio: encrypted,
  };
};

const writeUpload = async (upload: KeptUpload): Promise<void> => {
  const stored = await toStored(await requireDek(), upload);
  if (isEmptied) return;

  await putUpload(stored);
};

export const keepUpload = (upload: KeptUpload): void => {
  writes.set(upload.id, writeUpload(upload).catch(warn));
};

/** Resolves once the write ended, or has taken too long to wait for. */
export const uploadWritten = async (id: string): Promise<void> => {
  const write = writes.get(id);
  if (write) await within(write, WRITE_WAIT_MS);
};

export const forgetUpload = async (id: string): Promise<void> => {
  // After its write, or the write would bring it back.
  await writes.get(id);
  writes.delete(id);
  await deleteUpload(id).catch(warn);
};

const readUpload = async (
  dek: Dek,
  stored: StoredUpload,
): Promise<KeptUpload> => {
  const { id } = stored;
  const place: KeptPlace =
    stored.place.kind === "question"
      ? { kind: "question", key: await decryptText(dek, stored.place.key) }
      : stored.place;

  if (stored.kind === "photo") {
    const { kind, pickedAt, image } = stored;
    const bytes = await decryptBytes(dek, image);
    const blob = new Blob([bytes], { type: "image/jpeg" });
    return { kind, id, pickedAt, place, blob };
  }

  const { mimeType, durationMs, recordedAt, audio } = stored;
  const bytes = await decryptBytes(dek, audio);
  const blob = new Blob([bytes], { type: mimeType });

  return {
    kind: "voice",
    id,
    blob,
    mimeType,
    durationMs,
    recordedAt,
    place,
  };
};

/** Every kept one that can be read, oldest first. One that can't stays stored. */
export const readKeptUploads = async (): Promise<KeptUpload[]> => {
  try {
    const dek = await requireDek();
    const stored = await listUploads();
    const read = await Promise.allSettled(
      stored.map((upload) => readUpload(dek, upload)),
    );
    read.forEach((result) => {
      if (result.status === "rejected") warn(result.reason);
    });

    const uploads = read.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    return uploads.sort((a, b) => madeAt(a).localeCompare(madeAt(b)));
  } catch (e) {
    warn(e);
    return [];
  }
};

/** Drops every kept one, for Lock. Never rejects, and gives up after a while. */
export const emptyKeptUploads = async (): Promise<void> => {
  isEmptied = true;
  await within(clearUploads().catch(warn), EMPTY_WAIT_MS);
};
