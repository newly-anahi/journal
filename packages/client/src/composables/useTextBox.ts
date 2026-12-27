import { computed } from "vue";

import type { TextDrafts } from "../textDrafts";
import { useDraft } from "./useDraft";

/**
 * A box over the text draft of `key`: what it shows, and what typing in it
 * saves. `type` is handed what `stored` gives as it is, missing included.
 */
export function useTextBox(
  drafts: TextDrafts,
  key: string,
  stored: () => string | null | undefined,
  type: (key: string, text: string, shown?: string | null) => void = (
    ofKey,
    text,
    shown,
  ) => drafts.type(ofKey, text, shown ?? ""),
) {
  const { error, flush } = useDraft(drafts, key);

  const text = computed({
    get: () => drafts.get(key) ?? stored() ?? "",
    set: (typed: string) => type(key, typed, stored()),
  });
  const pending = computed(() => drafts.get(key) !== undefined);

  return { text, pending, error, flush };
}
