// Guards typed questions: one joined, reordered or dropped is lost without a word.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, type Prompt } from "../api";
import { hasUnsavedDrafts } from "../drafts";
import { usePromptBank } from "./usePromptBank";

vi.mock("../api", () => ({
  api: {
    prompt: { create: vi.fn(), list: vi.fn(async () => []) },
    promptGroup: { list: vi.fn(async () => []) },
  },
}));

const create = vi.mocked(api.prompt.create);

const stored = (text: string): Prompt => ({
  id: text,
  group_id: "set",
  position: 1,
  text,
});

const { newQuestionsOf, addQuestion, sendWaiting, loadPromptBank } =
  usePromptBank();

const add = (setId: string, text: string) => {
  newQuestionsOf(setId).text = text;
  return addQuestion(setId);
};

const waiting = (setId: string) => {
  return newQuestionsOf(setId).waiting.map((q) => [q.text, q.failed]);
};

const sent = () => create.mock.calls.map(([body]) => body.text);

beforeEach(() => {
  create.mockReset();
  create.mockImplementation(async (body) => stored(body.text));
});

describe("new questions", () => {
  it("stores them one at a time, in the order typed", async () => {
    let reply: (prompt: Prompt) => void = () => {};
    create.mockImplementationOnce(
      () => new Promise<Prompt>((resolve) => (reply = resolve)),
    );
    const first = add("order", "one");
    await add("order", "two");

    expect(newQuestionsOf("order").text).toBe("");
    expect(sent()).toEqual(["one"]);

    reply(stored("one"));
    await first;

    expect(sent()).toEqual(["one", "two"]);
    expect(waiting("order")).toEqual([]);
  });

  it("holds back those behind a failed one, as unsaved", async () => {
    create.mockRejectedValue(new Error("offline"));

    await add("failure", "one");
    await add("failure", "two");
    await add("failure", "three");

    expect(sent()).toEqual(["one"]);
    expect(waiting("failure")).toEqual([
      ["one", true],
      ["two", false],
      ["three", false],
    ]);
    expect(hasUnsavedDrafts("text")).toBe(true);
  });

  it("carries on with the rest on a retry", async () => {
    create.mockRejectedValueOnce(new Error("offline"));
    await add("retry", "one");
    await add("retry", "two");

    await sendWaiting("retry");

    expect(sent()).toEqual(["one", "one", "two"]);
    expect(waiting("retry")).toEqual([]);
  });

  it("drops all typed for a set the server says is gone", async () => {
    const gone = Object.assign(new Error("No such set"), { status: 404 });
    create.mockRejectedValue(gone);

    const first = add("gone", "one");
    await add("gone", "two");
    newQuestionsOf("gone").text = "three";
    await first;

    expect(sent()).toEqual(["one"]);
    expect(newQuestionsOf("gone")).toMatchObject({ text: "", waiting: [] });
  });

  it("drops the box of a set a load no longer lists", async () => {
    newQuestionsOf("unlisted").text = "one";

    await loadPromptBank();

    expect(newQuestionsOf("unlisted").text).toBe("");
  });
});
