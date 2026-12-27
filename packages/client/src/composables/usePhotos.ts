import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  shallowReactive,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

import { api, type Photo } from "../api";
import { download } from "../download";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import { uploadWritten } from "../keptUploads";
import { pickedTimes, shrinkPhoto } from "../photoFile";
import { createReload } from "../reload";
import { useEntries } from "./useEntries";
import {
  addUpload,
  discardUnsent,
  lastPhoto,
  sendUpload,
  unsentUploads,
  type Destination,
  type UnsentPhoto,
} from "./useUploads";

/** One of a day's photos. `unsent` is set until the server has it. */
export type DayPhoto = {
  id: string;
  pickedAt: string;
  unsent: UnsentPhoto | undefined;
};

/** How far the picks of one day got, and how many couldn't be read. */
type Adding = { done: number; total: number; unreadable: number };

// ============= Adding =============

// By target, outside the page: it goes on when the day is left.
const adding = shallowReactive(new Map<string, Adding>());
// One photo at a time, a later pick after the earlier.
const picks = createKeyedQueue();

const countDone = (target: string, isReadable: boolean): void => {
  const now = adding.get(target)!;
  const unreadable = now.unreadable + (isReadable ? 0 : 1);

  adding.set(target, { ...now, done: now.done + 1, unreadable });
};

const addPhotos = (files: File[], strip: Destination): Promise<void> => {
  const times = pickedTimes(files.length, Date.now());

  const before = adding.get(strip.target);
  const isRunning = before !== undefined && before.done < before.total;
  adding.set(
    strip.target,
    isRunning
      ? { ...before, total: before.total + files.length }
      : { done: 0, total: files.length, unreadable: 0 },
  );

  return picks("photos", async () => {
    for (const [i, file] of files.entries()) {
      const blob = await shrinkPhoto(file).catch(() => undefined);
      if (blob !== undefined) {
        const id = crypto.randomUUID();
        const pickedAt = times[i]!;
        void addUpload({ ...strip, kind: "photo", id, blob, pickedAt });
        await uploadWritten(id);
      }
      countDone(strip.target, blob !== undefined);
    }
  });
};

// ============= One day's =============

const byPickedTime = (a: DayPhoto, b: DayPhoto): number => {
  return a.pickedAt.localeCompare(b.pickedAt) || a.id.localeCompare(b.id);
};

// One day's photos, saved and unsent, with their images' object URLs: revoked
// once a photo goes and when the owner unmounts. `strip` is the day's.
export function usePhotos(
  entryId: Ref<string | undefined>,
  strip: Destination,
) {
  const photos = ref<Photo[]>([]);
  // True once the entry's list loaded.
  const loaded = ref(false);
  // Why the list didn't load, until a load works. `error` is the actions'.
  const loadError = ref<string | null>(null);
  const error = ref<string | null>(null);
  const downloading = ref(false);
  let isDisposed = false;

  const list = (id: string | undefined) =>
    id === undefined ? Promise.resolve([]) : api.photo.list(id);

  async function loadPhotos(id: string) {
    try {
      const listed = await list(id);
      if (entryId.value !== id) return;

      const listedIds = new Set(listed.map((p) => p.id));

      // One uploaded during the load may be missing from its answer.
      const uploaded = photos.value.filter((p) => !listedIds.has(p.id));
      photos.value = [...listed, ...uploaded];
      loaded.value = true;
      loadError.value = null;
    } catch (e) {
      if (entryId.value === id) loadError.value = messageOf(e);
    }
  }

  const reloadList = createReload(photos, () => list(entryId.value));

  /** The list again, and the images that didn't load. */
  async function reload() {
    retryImages();
    await reloadList();
  }

  /** The first load again, after it failed, and the images that didn't load. */
  async function retryLoad() {
    retryImages();
    if (entryId.value !== undefined) await loadPhotos(entryId.value);
  }

  watch(
    lastPhoto,
    (uploaded) => {
      if (!uploaded || uploaded.entry_id !== entryId.value) return;

      // The entry's list may have loaded it already.
      const known = photos.value.some((p) => p.id === uploaded.id);
      if (known) return;

      photos.value = [...photos.value, uploaded];
    },
    { flush: "sync" },
  );

  // Oldest pick first. A saved one wins over its unsent copy.
  const items = computed<DayPhoto[]>(() => {
    const saved = photos.value.map((photo) => ({
      id: photo.id,
      pickedAt: photo.created_at ?? "",
      unsent: undefined,
    }));
    const savedIds = new Set(saved.map((photo) => photo.id));

    const waiting = unsentUploads.value.flatMap((item) => {
      const isHere = item.kind === "photo" && item.target === strip.target;
      if (!isHere || savedIds.has(item.id)) return [];

      return [{ id: item.id, pickedAt: item.pickedAt, unsent: item }];
    });

    return [...saved, ...waiting].sort(byPickedTime);
  });

  // ============= Images =============

  // Object URLs by photo id.
  const urls = shallowReactive(new Map<string, string>());
  // The saved photos whose image didn't load.
  const unloaded = shallowReactive(new Set<string>());
  const fetching = new Set<string>();

  async function loadImage(id: string) {
    if (fetching.has(id)) return;

    fetching.add(id);
    unloaded.delete(id);

    try {
      const blob = await api.photo.image(id);
      const isWanted = items.value.some((item) => item.id === id);
      if (!isDisposed && isWanted) urls.set(id, URL.createObjectURL(blob));
    } catch {
      unloaded.add(id);
    } finally {
      fetching.delete(id);
    }
  }

  // Another day's stay in `unloaded`: only this day's are tried.
  function retryImages() {
    const failed = items.value.filter((item) => unloaded.has(item.id));
    failed.forEach((item) => loadImage(item.id));
  }

  function revoke(id: string) {
    URL.revokeObjectURL(urls.get(id)!);
    urls.delete(id);
  }

  watch(
    items,
    (shown) => {
      const ids = new Set(shown.map((item) => item.id));
      [...urls.keys()].filter((id) => !ids.has(id)).forEach(revoke);

      shown.forEach((item) => {
        if (urls.has(item.id) || unloaded.has(item.id)) return;

        // A just-saved one keeps the URL made from its unsent copy.
        if (item.unsent) {
          urls.set(item.id, URL.createObjectURL(item.unsent.blob));
        } else loadImage(item.id);
      });
    },
    { immediate: true },
  );

  // ============= Actions =============

  async function downloadPhoto(id: string, filename: string) {
    if (downloading.value) return;

    downloading.value = true;
    error.value = null;

    try {
      const blob = await api.photo.image(id);
      await download(filename, blob);
    } catch (e) {
      error.value = `Photo not downloaded: ${messageOf(e)}`;
    } finally {
      downloading.value = false;
    }
  }

  async function removePhoto(id: string) {
    error.value = null;
    // Saved, but its reply was lost: sending it again would bring it back.
    discardUnsent(id);

    try {
      await api.photo.remove(id);
      photos.value = photos.value.filter((p) => p.id !== id);
      // The day may hold nothing now.
      useEntries()
        .reloadEntries()
        .catch(() => {});
    } catch (e) {
      error.value = `Photo not deleted: ${messageOf(e)}`;
    }
  }

  watch(
    entryId,
    (id) => {
      photos.value = [];
      loaded.value = false;
      loadError.value = null;
      error.value = null;
      if (id !== undefined) loadPhotos(id);
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    isDisposed = true;
    [...urls.keys()].forEach(revoke);
  });

  return {
    items,
    loaded,
    loadError,
    retryLoad,
    reload,
    error,
    downloading,
    urls,
    unloaded,
    loadImage,
    adding: computed(() => adding.get(strip.target)),
    add: (files: File[]) => addPhotos(files, strip),
    sendUpload,
    discardUnsent,
    downloadPhoto,
    removePhoto,
  };
}

export type DayPhotos = ReturnType<typeof usePhotos>;

const photosKey: InjectionKey<DayPhotos> = Symbol("dayPhotos");

// One day's photos, provided once for the page and the grid under it.
export function providePhotos(
  entryId: Ref<string | undefined>,
  strip: Destination,
): DayPhotos {
  const photos = usePhotos(entryId, strip);
  provide(photosKey, photos);

  return photos;
}

export function injectPhotos(): DayPhotos {
  const photos = inject(photosKey);
  if (!photos) throw new Error("injectPhotos needs a providePhotos above it");
  return photos;
}
