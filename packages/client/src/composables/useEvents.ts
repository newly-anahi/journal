import { ref } from "vue";

import { api, type JournalEvent, type SaveEventBody } from "../api";
import { createKeyedQueue } from "../keyedQueue";
import { createFirstLoad, createReload } from "../reload";

// Module-level singleton: every screen shares one list, in no order.
const events = ref<JournalEvent[]>([]);
const loaded = ref(false);
// One event's writes run in order: a late save would undo a delete.
const inOrder = createKeyedQueue();

// ============= Loading =============

const firstLoad = createFirstLoad(events, () => api.events.list());

const fetchEvents = async () => {
  await firstLoad();
  loaded.value = true;
};

// One load at a time, so a slower one can't put an old list back.
let loading: Promise<void> | undefined;

const loadEvents = (): Promise<void> => {
  loading ??= fetchEvents().finally(() => (loading = undefined));

  return loading;
};

const refreshEvents = createReload(events, () => api.events.list());

const reloadEvents = async () => {
  if (!loaded.value) return loadEvents();

  await refreshEvents();
};

// ============= Editing =============

const without = (id: string) => events.value.filter((e) => e.id !== id);

// Each rejects when the server doesn't take it, and then nothing changes.
function saveEvent(id: string, body: SaveEventBody) {
  return inOrder(id, async () => {
    const saved = await api.events.save(id, body);
    events.value = [...without(saved.id), saved];
  });
}

function removeEvent(id: string) {
  return inOrder(id, async () => {
    await api.events.remove(id);
    events.value = without(id);
  });
}

export function useEvents() {
  return { events, loaded, loadEvents, reloadEvents, saveEvent, removeEvent };
}
