// Guards Lock's question: text missing from it is dropped without a word.
import { expect, it, vi } from "vitest";

import { api } from "../api";
import { hasUnsavedDrafts } from "../drafts";
import { usePromptBank } from "./usePromptBank";

vi.mock("../api", () => ({ api: { prompt: { create: vi.fn() } } }));

it("counts a new question that failed to save", async () => {
  vi.mocked(api.prompt.create).mockRejectedValue(new Error("offline"));
  const { newTextOf, addQuestion } = usePromptBank();
  newTextOf("set").text = "What went well?";

  await addQuestion("set");

  expect(hasUnsavedDrafts("text")).toBe(true);
});
