import { ref, shallowRef } from "vue";

import { api } from "../api";
import { flushDrafts } from "../drafts";
import { messageOf } from "../errors";

// One list of texts to search. A later load keeps the rows until it has new ones.
function createSearchList<T>(fetchRows: () => Promise<T[]>) {
  const rows = shallowRef<T[]>([]);
  const loaded = ref(false);
  const error = ref<string | null>(null);
  let running: Promise<void> | undefined;

  async function run() {
    try {
      // Text still being saved would be missing from the list.
      await flushDrafts();
      rows.value = await fetchRows();
      loaded.value = true;
      error.value = null;
    } catch (e) {
      error.value = messageOf(e);
    }
    running = undefined;
  }

  const load = () => (running ??= run());

  return { rows, loaded, error, load };
}

// Module-level, so a reopened search shows what it had. Lock reloads the page.
const answers = createSearchList(() => api.promptResponse.listAnswered());
const voiceTexts = createSearchList(() => api.recording.listTranscripts());
// Whether the search was ever used.
let used = false;

function loadSearchTexts() {
  used = true;
  answers.load();
  voiceTexts.load();
}

const wasUsed = () => used;

/** The answers and voice texts, for the search only. Loads nothing until asked. */
export function useSearchTexts() {
  return { answers, voiceTexts, loadSearchTexts, wasUsed };
}
