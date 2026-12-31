// Unsent voice notes and photos in IndexedDB, in a database of their own: the
// key's is never opened at another version. The names inside predate photos.

/** Where one belongs. A question's wording is encrypted. */
type StoredPlace =
  | { kind: "day"; date: string }
  | { kind: "question"; key: string }
  | { kind: "note"; id: string }
  | { kind: "rows"; entryId: string; answerId: string | undefined };

/** A voice note as stored, its audio encrypted. */
export type StoredVoiceNote = {
  /** Absent on one stored before photos. */
  kind?: "voice";
  id: string;
  mimeType: string;
  durationMs: number;
  recordedAt: string;
  place: StoredPlace;
  audio: Uint8Array<ArrayBuffer>;
};

/** A photo as stored, its file encrypted. */
export type StoredPhoto = {
  kind: "photo";
  id: string;
  pickedAt: string;
  place: StoredPlace;
  image: Uint8Array<ArrayBuffer>;
};

export type StoredUpload = StoredVoiceNote | StoredPhoto;

const DB_NAME = "journal-clips";
const STORE_NAME = "clips";

const openDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// Resolves once the transaction committed: a full disk fails only there.
const inTransaction = async <T>(
  mode: IDBTransactionMode,
  makeRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const db = await openDb();

  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const request = makeRequest(transaction.objectStore(STORE_NAME));

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
};

export const putUpload = async (upload: StoredUpload): Promise<void> => {
  await inTransaction("readwrite", (store) => store.put(upload));
};

export const deleteUpload = async (id: string): Promise<void> => {
  await inTransaction("readwrite", (store) => store.delete(id));
};

// Only `putUpload` writes here.
export const listUploadIds = async (): Promise<string[]> => {
  const ids = await inTransaction("readonly", (store) => store.getAllKeys());
  return ids as string[];
};

/** Undefined once it's deleted. */
export const getUpload = async (
  id: string,
): Promise<StoredUpload | undefined> => {
  return inTransaction("readonly", (store) => store.get(id));
};

export const clearUploads = async (): Promise<void> => {
  await inTransaction("readwrite", (store) => store.clear());
};
