import { ref } from "vue";

import { api, type Block, type SaveBlockBody } from "../api";
import { createKeyedQueue } from "../keyedQueue";
import { createFirstLoad, createReload } from "../reload";

// Module-level singleton: every screen shares one list, in no order.
const blocks = ref<Block[]>([]);
const loaded = ref(false);
// One block's writes run in order: a late save would undo a delete.
const inOrder = createKeyedQueue();

// ============= Loading =============

const firstLoad = createFirstLoad(blocks, () => api.blocks.list());

const fetchBlocks = async () => {
  await firstLoad();
  loaded.value = true;
};

// One load at a time, so a slower one can't put an old list back.
let loading: Promise<void> | undefined;

const loadBlocks = (): Promise<void> => {
  loading ??= fetchBlocks().finally(() => (loading = undefined));

  return loading;
};

const refreshBlocks = createReload(blocks, () => api.blocks.list());

const reloadBlocks = async () => {
  if (!loaded.value) return loadBlocks();

  await refreshBlocks();
};

// ============= Editing =============

const without = (id: string) => blocks.value.filter((b) => b.id !== id);

// Each rejects when the server doesn't take it, and then nothing changes.
function saveBlock(id: string, body: SaveBlockBody) {
  return inOrder(id, async () => {
    const saved = await api.blocks.save(id, body);
    blocks.value = [...without(saved.id), saved];
  });
}

function removeBlock(id: string) {
  return inOrder(id, async () => {
    await api.blocks.remove(id);
    blocks.value = without(id);
  });
}

export function useBlocks() {
  return { blocks, loaded, loadBlocks, reloadBlocks, saveBlock, removeBlock };
}
