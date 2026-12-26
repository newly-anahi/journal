// Guards an answer reopened while its save is still running: a list loaded
// too early shows the old text, and the next edit saves over the new one.
import { effectScope, ref } from "vue";
import { expect, it, vi } from "vitest";
import { api, type PromptResponse } from "../api";
import { createDrafts } from "../drafts";
import { shareRows, usePromptResponses } from "./usePromptResponses";

vi.mock("../api", () => ({
  api: { promptResponse: { listForEntry: vi.fn(), update: vi.fn() } },
}));

const answer = (response: string | null): PromptResponse => ({
  id: "answer",
  entry_id: "entry",
  prompt_text: "What went well?",
  response,
  prompt_group_id: null,
});

it("loads the answers only after an unsaved one was sent", async () => {
  let stored = answer(null);
  let finishSave = () => {};
  vi.mocked(api.promptResponse.listForEntry).mockImplementation(() =>
    Promise.resolve([stored]),
  );
  vi.mocked(api.promptResponse.update).mockImplementation(
    () =>
      new Promise((resolve) => {
        finishSave = () => {
          stored = answer("the walk");
          resolve(stored);
        };
      }),
  );

  const drafts = createDrafts<string>((id, response) =>
    api.promptResponse.update(id, { response }),
  );
  drafts.schedule("answer", "the walk");
  const scope = effectScope();
  const list = scope.run(() => usePromptResponses(ref("entry")));
  await vi.waitFor(() => expect(api.promptResponse.update).toHaveBeenCalled());
  expect(api.promptResponse.listForEntry).not.toHaveBeenCalled();

  finishSave();
  await vi.waitFor(() => expect(list?.loaded.value).toBe(true));

  expect(list?.responses.value.at(0)?.response).toBe("the walk");
  scope.stop();
});

it("keeps a row saved while its list was loading", async () => {
  const listed = Promise.withResolvers<PromptResponse[]>();
  vi.mocked(api.promptResponse.listForEntry).mockReturnValue(listed.promise);
  const scope = effectScope();
  const list = scope.run(() => usePromptResponses(ref("entry")));
  await vi.waitFor(() =>
    expect(api.promptResponse.listForEntry).toHaveBeenCalled(),
  );

  shareRows([answer("Good, we walked")]);
  listed.resolve([answer("Good")]);
  await vi.waitFor(() => expect(list?.loaded.value).toBe(true));

  expect(list?.responses.value.at(0)?.response).toBe("Good, we walked");
  scope.stop();
});
