// Guards a question added to a set today already started: a second row for it
// shows as the same question twice.
import { DateTime } from "luxon";
import { expect, it, vi } from "vitest";

import { api, type PromptResponse } from "../api";
import { usePromptBank } from "./usePromptBank";

vi.mock("../api", () => ({
  api: {
    entry: { list: vi.fn() },
    prompt: { create: vi.fn() },
    promptResponse: { create: vi.fn(), listForEntry: vi.fn() },
  },
}));

const row = (text: string): PromptResponse => ({
  id: text,
  entry_id: "entry",
  prompt_text: text,
  response: null,
  prompt_group_id: "set",
});

it("stores a new question on today once, though saved twice", async () => {
  const rows = [row("Good?")];
  vi.mocked(api.entry.list).mockResolvedValue([
    {
      id: "entry",
      entry_date: DateTime.now().toISODate(),
      name: "",
      body: null,
      favorite: false,
      has_answer_or_recording: false,
    },
  ]);
  vi.mocked(api.prompt.create).mockResolvedValue({
    id: "bad",
    group_id: "set",
    position: 1,
    text: "Bad?",
  });
  vi.mocked(api.promptResponse.listForEntry).mockImplementation(async () => [
    ...rows,
  ]);
  // The row is stored, but the first reply is lost.
  vi.mocked(api.promptResponse.create).mockImplementation(async (_, body) => {
    rows.push(row(body.prompt_text));
    throw new Error("No reply");
  });
  const { createQuestion } = usePromptBank();

  await expect(createQuestion("bad", "set", "Bad?")).rejects.toThrow();
  await createQuestion("bad", "set", "Bad?");

  expect(rows.map((r) => r.prompt_text)).toEqual(["Good?", "Bad?"]);
});
