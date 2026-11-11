import { inject, provide, ref, type InjectionKey, type Ref } from "vue";

import { api, type PromptResponse } from "../api";
import { useAction } from "./useAction";

/**
 * One entry's prompt responses, loaded once when this runs, plus the actions
 * that change them. A failure of any action lands in `error`; `attempt` lets
 * the owner record its own failures there too.
 */
export function usePromptResponses(entryId: Ref<string>) {
  const { error, attempt } = useAction();
  const responses = ref<PromptResponse[]>([]);
  // True once the first load succeeded, so an empty list is known to be empty.
  const loaded = ref(false);

  attempt(async () => {
    responses.value = await api.promptResponse.listForEntry(entryId.value);
    loaded.value = true;
  });

  // Clearing a response back to blank reverts it to "unanswered" (null),
  // rather than persisting an empty-string answer. Callers keep their own
  // draft, so the saved text only updates the list, never a textarea.
  function saveResponse(id: string, text: string): Promise<boolean> {
    return attempt(async () => {
      const saved = await api.promptResponse.update(id, {
        response: text.trim() === "" ? null : text,
      });
      const index = responses.value.findIndex((item) => item.id === id);
      if (index !== -1) responses.value[index] = saved;
    });
  }

  // A one-off prompt typed onto the entry, not from the prompt bank.
  function addPrompt(text: string): Promise<boolean> {
    return attempt(async () => {
      const created = await api.promptResponse.create(entryId.value, {
        prompt_text: text,
      });
      responses.value.push(created);
    });
  }

  /** Attaches a copy of every prompt in each group, one group at a time. Attaching a group again adds its prompts again. */
  function addGroups(groupIds: string[]): Promise<boolean> {
    return attempt(async () => {
      for (const groupId of groupIds) {
        const created = await api.entry.addPromptGroup(entryId.value, {
          group_id: groupId,
        });
        responses.value.push(...created);
      }
    });
  }

  function removePrompt(id: string): Promise<boolean> {
    return attempt(async () => {
      await api.promptResponse.remove(id);
      responses.value = responses.value.filter((item) => item.id !== id);
    });
  }

  return {
    responses,
    loaded,
    error,
    attempt,
    saveResponse,
    addPrompt,
    addGroups,
    removePrompt,
  };
}

export type EntryPromptResponses = ReturnType<typeof usePromptResponses>;

const promptResponsesKey: InjectionKey<EntryPromptResponses> = Symbol(
  "entryPromptResponses",
);

// PhoneDayEntry provides one entry's responses, so switching tabs doesn't reload them.
export function providePromptResponses(entryId: Ref<string>): void {
  provide(promptResponsesKey, usePromptResponses(entryId));
}

export function injectPromptResponses(): EntryPromptResponses {
  const promptResponses = inject(promptResponsesKey);
  if (!promptResponses) {
    throw new Error("The questions tab needs PhoneDayEntry's responses");
  }
  return promptResponses;
}
