// Unsent voice notes in IndexedDB, in a database of their own: the key's is
// never opened at another version.

/** A clip as stored. Its audio and a question's wording are encrypted. */
export type StoredClip = {
  id: string;
  mimeType: string;
  durationMs: number;
  recordedAt: string;
  place:
    | { kind: "day"; date: string }
    | { kind: "question"; key: string }
    | { kind: "rows"; entryId: string; answerId: string | undefined };
  audio: Uint8Array<ArrayBuffer>;
};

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

export const putClip = async (clip: StoredClip): Promise<void> => {
  await inTransaction("readwrite", (store) => store.put(clip));
};

export const deleteClip = async (id: string): Promise<void> => {
  await inTransaction("readwrite", (store) => store.delete(id));
};

// Only `putClip` writes here.
export const listClips = async (): Promise<StoredClip[]> => {
  return inTransaction("readonly", (store) => store.getAll());
};

export const clearClips = async (): Promise<void> => {
  await inTransaction("readwrite", (store) => store.clear());
};
