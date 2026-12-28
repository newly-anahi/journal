import { ref, type Ref } from "vue";

import { onForget, unlessForgotten } from "./memory";
import { createReload } from "./reload";

type Kept<T> = {
  list: Ref<T[]>;
  loaded: Ref<boolean>;
  refresh: () => Promise<void>;
  asking: Promise<void> | undefined;
};

type Options<T> = {
  sort?: (list: T[]) => T[];
  /** Runs each time a list was loaded or loaded again. */
  landed?: (entryId: string, list: T[]) => void;
};

/**
 * One kind of list an entry has, like its photos, kept in memory by entry id
 * for every screen. Every change to one goes through here, on screen or not.
 */
export const createEntryLists = <T extends { id: string }>(
  load: (entryId: string) => Promise<T[]>,
  { sort = (list) => list, landed }: Options<T> = {},
) => {
  const kept = new Map<string, Kept<T>>();
  // Deleted here: a reply older than the delete doesn't bring one back.
  const removed = new Set<string>();
  onForget(() => {
    kept.clear();
    removed.clear();
  });

  const present = (list: T[]) => list.filter((item) => !removed.has(item.id));

  const listFor = async (entryId: string): Promise<T[]> => {
    const listed = await unlessForgotten(() => load(entryId));

    return sort(present(listed));
  };

  const keptOf = (entryId: string): Kept<T> => {
    const known = kept.get(entryId);
    if (known) return known;

    const list = ref([]) as Ref<T[]>;
    const refresh = createReload(list, () => listFor(entryId));
    const made = { list, loaded: ref(false), refresh, asking: undefined };
    kept.set(entryId, made);
    return made;
  };

  const firstLoad = async (entryId: string, own: Kept<T>): Promise<void> => {
    const listed = await listFor(entryId);

    // What was put in meanwhile is missing from the reply, or newer.
    const held = new Map(own.list.value.map((item) => [item.id, item]));
    const listedIds = new Set(listed.map((item) => item.id));
    const added = own.list.value.filter((item) => !listedIds.has(item.id));
    const merged = listed.map((item) => held.get(item.id) ?? item);
    own.list.value = sort([...merged, ...added]);
    own.loaded.value = true;
  };

  /** The entry's list as it is in memory, empty for no entry. */
  const listOf = (entryId: string | undefined): T[] => {
    return entryId === undefined ? [] : keptOf(entryId).list.value;
  };

  /** Whether the entry's list was loaded, so an empty one is known empty. */
  const isLoaded = (entryId: string | undefined): boolean => {
    return entryId !== undefined && keptOf(entryId).loaded.value;
  };

  /**
   * Asks for the entry's list, anew once it has one. A call while one is out
   * gets that one.
   */
  const ask = (entryId: string): Promise<void> => {
    const own = keptOf(entryId);
    if (own.asking) return own.asking;

    const run = own.loaded.value ? own.refresh() : firstLoad(entryId, own);
    own.asking = run
      .then(() => landed?.(entryId, own.list.value))
      .finally(() => (own.asking = undefined));
    return own.asking;
  };

  /** Puts a stored item in the entry's list, in place of the one with its id. */
  const put = (entryId: string, item: T): void => {
    if (removed.has(item.id)) return;

    const { list } = keptOf(entryId);
    const index = list.value.findIndex((other) => other.id === item.id);
    if (index === -1) list.value = sort([...list.value, item]);
    else list.value[index] = item;
  };

  /** Like `put`, but one already listed stays as it is. */
  const add = (entryId: string, item: T): void => {
    const isListed = listOf(entryId).some((other) => other.id === item.id);
    if (!isListed) put(entryId, item);
  };

  /** Takes a deleted item out for good. */
  const remove = (entryId: string, id: string): void => {
    removed.add(id);

    const { list } = keptOf(entryId);
    list.value = present(list.value);
  };

  return { listOf, isLoaded, ask, put, add, remove };
};
