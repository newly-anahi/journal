// The unwrapped DEK, kept per device in IndexedDB so a reload stays unlocked.
// A non-extractable CryptoKey survives structured clone, so the key bytes are
// never readable by page script.

import type { Dek } from "@journal/common";

const DB_NAME = "journal-keys";
const STORE_NAME = "keys";
const DEK_ID = "dek";

const openDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const inTransaction = async <T>(
  mode: IDBTransactionMode,
  makeRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const db = await openDb();

  try {
    return await new Promise<T>((resolve, reject) => {
      const store = db.transaction(STORE_NAME, mode).objectStore(STORE_NAME);
      const request = makeRequest(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
};

export const getDek = async (): Promise<Dek | undefined> => {
  const value = await inTransaction("readonly", (store) => store.get(DEK_ID));

  // IndexedDB returns an untyped value: only `setDek` writes here, always a Dek.
  return value instanceof CryptoKey ? (value as Dek) : undefined;
};

export const setDek = async (dek: Dek): Promise<void> => {
  await inTransaction("readwrite", (store) => store.put(dek, DEK_ID));
};

export const clearDek = async (): Promise<void> => {
  await inTransaction("readwrite", (store) => store.delete(DEK_ID));
};
