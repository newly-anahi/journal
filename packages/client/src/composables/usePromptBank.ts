import { ref, shallowReactive } from "vue";

import { api } from "../api";
import type { BankGroup } from "../dayQuestions";
import { messageOf } from "../errors";
import { sortByName } from "../sort";

// Module-level singleton: every day shows the one bank.
const bank = ref<BankGroup[]>([]);
const loaded = ref(false);
const error = ref<string | null>(null);

/** Sets the server said are deleted, until the bank loads again. */
export const goneSets = shallowReactive(new Set<string>());

/** Loads the sets with their prompts. A failure keeps the bank there was. */
async function loadPromptBank(): Promise<void> {
  error.value = null;

  try {
    const [groups, prompts] = await Promise.all([
      api.promptGroup.list(),
      api.prompt.list(),
    ]);
    bank.value = sortByName(groups).map((group) => ({
      ...group,
      prompts: prompts.filter((prompt) => prompt.group_id === group.id),
    }));
    loaded.value = true;
    goneSets.clear();
  } catch (e) {
    error.value = messageOf(e);
  }
}

export function usePromptBank() {
  return { bank, loaded, error, loadPromptBank };
}
