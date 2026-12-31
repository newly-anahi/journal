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
import { unreachable, UNREACHABLE_MESSAGE } from "../connection";
import { download } from "../download";
import { createEntryLists } from "../entryLists";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import { onForget, unlessForgotten } from "../memory";
import { uploadWritten } from "../keptUploads";
import { photoFilename, pickedTimes, readPhoto } from "../photoFile";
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
import { useArrived } from "./usePage";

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
      // Our own bytes: the gallery's file can change or go.
      const blob = await readPhoto(file).catch(() => undefined);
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

// ============= Kept in memory =============

/** Every entry's photos kept in memory. */
export const photoLists = createEntryLists<Photo>((entryId) =>
  api.photo.list(entryId),
);

watch(
  lastPhoto,
  (uploaded) => {
    if (uploaded) photoLists.add(uploaded.entry_id, uploaded);
  },
  { flush: "sync" },
);

// Images by photo id, and those being fetched.
const images = shallowReactive(new Map<string, Blob>());
const arriving = new Map<string, Promise<Blob>>();
onForget(() => {
  images.clear();
  arriving.clear();
});

export const heldImage = (id: string): Blob | undefined => images.get(id);

/** The photo's image, from memory or fetched once however many ask. */
export const imageOf = (id: string): Promise<Blob> => {
  const held = images.get(id);
  if (held) return Promise.resolve(held);

  const running = arriving.get(id);
  if (running) return running;

  const fetched = unlessForgotten(() => api.photo.image(id))
    .then((blob) => {
      images.set(id, blob);
      return blob;
    })
    .finally(() => arriving.delete(id));
  arriving.set(id, fetched);
  return fetched;
};

// One at a time: together on a slow line, each outlasts its limit.
const turns = createKeyedQueue();
// How many are in that queue, the one running included.
let inLine = 0;

/** Runs `fetch` after those asked before it. */
const inTurn = async (
  fetch: (hasWaited: boolean) => Promise<void>,
): Promise<void> => {
  const hasWaited = inLine > 0;
  inLine += 1;

  try {
    await turns("images", () => fetch(hasWaited));
  } finally {
    inLine -= 1;
  }
};

/** Resolves once no image is on its way, or waiting to be. */
export const imagesArrived = async (): Promise<void> => {
  await turns("images", async () => {});
  await Promise.allSettled(arriving.values());
};

/** Drops every image but those of `ids`: they're big. */
export const keepImages = (ids: Set<string>): void => {
  const others = [...images.keys()].filter((id) => !ids.has(id));
  others.forEach((id) => images.delete(id));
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
  const photos = computed(() => photoLists.listOf(entryId.value));
  // True once the entry's list loaded.
  const loaded = computed(() => photoLists.isLoaded(entryId.value));
  // Why the list didn't load, until a load works. `error` is the actions'.
  const loadError = ref<string | null>(null);
  const error = ref<string | null>(null);
  const downloading = ref(false);
  const arrived = useArrived();
  let isDisposed = false;

  async function loadPhotos(id: string) {
    // Behind a list already shown, a failure says nothing.
    const isShown = photoLists.isLoaded(id);
    try {
      await photoLists.ask(id);
      if (entryId.value === id) loadError.value = null;
    } catch (e) {
      if (entryId.value === id && !isShown) loadError.value = messageOf(e);
    }
  }

  /** The list again, and the images that didn't load. */
  async function reload() {
    retryImages();
    const id = entryId.value;
    if (id !== undefined) await photoLists.ask(id);
  }

  /** The first load again, after it failed, and the images that didn't load. */
  async function retryLoad() {
    retryImages();
    if (entryId.value !== undefined) await loadPhotos(entryId.value);
  }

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

    // Not gone, and not come in another way.
    const isWanted = () =>
      !urls.has(id) && items.value.some((item) => item.id === id);

    try {
      await inTurn(async (hasWaited) => {
        // A day left asks again as it arrives.
        if (isDisposed || !arrived.value || !isWanted()) return;
        // Else each would wait out its own time limit.
        if (hasWaited && unreachable.value && !heldImage(id)) {
          throw new Error(UNREACHABLE_MESSAGE);
        }

        const blob = await imageOf(id);
        if (!isDisposed && isWanted()) urls.set(id, URL.createObjectURL(blob));
      });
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
    [
      items,
      arrived,
      // A page beside takes what comes in.
      () => items.value.map((item) => images.has(item.id)),
    ],
    ([shown, isHere]) => {
      const ids = new Set(shown.map((item) => item.id));
      [...urls.keys()].filter((id) => !ids.has(id)).forEach(revoke);

      shown.forEach((item) => {
        if (urls.has(item.id) || unloaded.has(item.id)) return;

        // A just-saved one keeps the URL made from its unsent copy.
        const blob = item.unsent?.blob ?? heldImage(item.id);
        if (blob) urls.set(item.id, URL.createObjectURL(blob));
        // A page beside waits: its fetches would slow the one shown.
        else if (isHere) loadImage(item.id);
        // Kept, so the saved photo needs no fetch on the next visit.
        if (item.unsent) images.set(item.id, item.unsent.blob);
      });
    },
    { immediate: true },
  );

  // ============= Actions =============

  /** Saves it as `name`, the extension added by what it is. */
  async function downloadPhoto(id: string, name: string) {
    if (downloading.value) return;

    downloading.value = true;
    error.value = null;

    try {
      const blob = await api.photo.image(id);
      await download(photoFilename(name, blob.type), blob);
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
      // Read before the wait: an unsent one isn't in the list.
      const owner = entryId.value;
      await api.photo.remove(id);
      if (owner !== undefined) photoLists.remove(owner, id);
      images.delete(id);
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
