// Guards a day's typed answers: a second row, or an answer on a dead row,
// shows no error.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, type Entry, type PromptResponse } from "./api";
import { useEntries } from "./composables/useEntries";
import { goneSets } from "./composables/usePromptBank";
import {
  dayQuestions,
  questionDrafts,
  typeAnswer,
  type BankGroup,
} from "./dayQuestions";

vi.mock("./api", () => ({
  api: {
    entry: { list: vi.fn(), create: vi.fn(), addPromptGroup: vi.fn() },
    promptResponse: {
      create: vi.fn(),
      update: vi.fn(),
      listForEntry: vi.fn(),
    },
  },
}));

const DATE = "2026-12-24";

const bank: BankGroup[] = [
  {
    id: "set",
    name: "Evening",
    description: null,
    days: [],
    prompts: ["Good?", "Bad?"].map((text, position) => ({
      id: text,
      group_id: "set",
      position,
      text,
    })),
  },
];

const { loadEntries, reloadEntries } = useEntries();

// What the server holds.
let entry: Entry | undefined;
let rows: PromptResponse[];
let setDeleted: boolean;
let made = 0;

const notFound = () =>
  Object.assign(new Error("Not found"), { status: 404 as const });

const addRow = (entryId: string, text: string, setId: string | null) => {
  if (entryId !== entry?.id) throw notFound();

  const row = {
    id: `row${++made}`,
    entry_id: entryId,
    prompt_text: text,
    response: null,
    prompt_group_id: setId,
  };
  rows.push(row);
  return row;
};

const keys = () =>
  dayQuestions([], bank, DATE).others[0]!.questions.map((q) => q.key);

const answers = () => rows.map((r) => [r.prompt_text, r.response]);

const save = async (key: string, text: string, shown?: string) => {
  typeAnswer(key, text, shown);
  await questionDrafts.flush(key);
};

beforeEach(async () => {
  vi.resetAllMocks();
  entry = undefined;
  rows = [];
  setDeleted = false;
  goneSets.clear();

  vi.mocked(api.entry.list).mockImplementation(async () =>
    entry ? [entry] : [],
  );
  vi.mocked(api.entry.create).mockImplementation(async ({ entry_date }) => {
    const id = `entry${++made}`;
    entry ??= {
      id,
      entry_date,
      name: "",
      body: null,
      favorite: false,
      has_answer_or_recording: false,
    };
    return entry;
  });
  vi.mocked(api.entry.addPromptGroup).mockImplementation(
    async (entryId, { group_id }) => {
      if (setDeleted || entryId !== entry?.id) throw notFound();

      if (!rows.some((r) => r.prompt_group_id === group_id)) {
        addRow(entryId, "Good?", group_id);
        addRow(entryId, "Bad?", group_id);
      }
      return rows.filter((r) => r.prompt_group_id === group_id);
    },
  );
  vi.mocked(api.promptResponse.create).mockImplementation(
    async (entryId, body) => {
      if (setDeleted && body.prompt_group_id) throw notFound();
      return addRow(entryId, body.prompt_text, body.prompt_group_id ?? null);
    },
  );
  vi.mocked(api.promptResponse.listForEntry).mockImplementation(async () =>
    rows.map((row) => ({ ...row })),
  );
  vi.mocked(api.promptResponse.update).mockImplementation(
    async (id, { response }) => {
      const row = rows.find((r) => r.id === id);
      if (!row) throw notFound();

      row.response = response;
      return row;
    },
  );
  // An empty list, so no row from an earlier test counts.
  await loadEntries();
});

describe("a day's typed answers", () => {
  it("adds the set with the first answer only", async () => {
    const [good, bad] = keys();

    await save(good!, "walk");
    await save(bad!, "rain");

    expect(api.entry.addPromptGroup).toHaveBeenCalledTimes(1);
    expect(answers()).toEqual([
      ["Good?", "walk"],
      ["Bad?", "rain"],
    ]);
  });

  it("stores each of two answers typed at once", async () => {
    const [good, bad] = keys();

    await Promise.all([save(good!, "walk"), save(bad!, "rain")]);

    expect(answers()).toEqual([
      ["Good?", "walk"],
      ["Bad?", "rain"],
    ]);
  });

  it("sends the newest text typed while the set is added", async () => {
    const [good] = keys();

    typeAnswer(good!, "wal");
    const saving = questionDrafts.flush(good!);
    typeAnswer(good!, "walk");
    await saving;
    await questionDrafts.flush(good!);

    expect(answers().at(0)).toEqual(["Good?", "walk"]);
  });

  it("stays in its set under an older wording", async () => {
    const [good] = keys();
    await useEntries().ensureEntry(DATE);
    addRow(entry!.id, "Good things?", "set");

    await save(good!, "walk");

    expect(rows.at(1)).toMatchObject({
      prompt_group_id: "set",
      response: "walk",
    });
  });

  it("is stored with no set once the set is deleted", async () => {
    const [good] = keys();
    setDeleted = true;

    await save(good!, "walk");

    expect(rows).toMatchObject([{ prompt_group_id: null, response: "walk" }]);
    expect(questionDrafts.get(good!)).toBeUndefined();
  });

  it("makes the entry again after it was deleted", async () => {
    const [good] = keys();
    await save(good!, "walk");
    entry = undefined;
    rows = [];
    await reloadEntries();

    await save(good!, "again");

    expect(answers().at(0)).toEqual(["Good?", "again"]);
  });

  // An answer written on the laptop, which the phone's box never showed.
  const answerElsewhere = async (text: string) => {
    await useEntries().ensureEntry(DATE);
    addRow(entry!.id, "Good?", "set");
    rows[0]!.response = text;
  };

  it("goes under an answer the box never showed", async () => {
    const [good] = keys();
    await answerElsewhere("laptop");

    await save(good!, "phone");
    await questionDrafts.flush(good!);

    expect(answers().at(0)).toEqual(["Good?", "laptop\n\nphone"]);
  });

  it("merges it once", async () => {
    const [good] = keys();
    await answerElsewhere("laptop");
    await save(good!, "phone");
    await questionDrafts.flush(good!);

    const shown = rows[0]!.response!;
    await save(good!, `${shown} more`, shown);

    expect(answers().at(0)).toEqual(["Good?", "laptop\n\nphone more"]);
  });
});

describe("a day's sets", () => {
  // DATE is a Thursday.
  const set = (name: string, days: number[]): BankGroup => ({
    id: name,
    name,
    description: null,
    days,
    prompts: [{ id: name, group_id: name, position: 1, text: "Good?" }],
  });
  const groups = [
    set("answered", [1]),
    set("picked", [4]),
    set("both", [4, 5]),
    set("neither", []),
  ];
  const row = (setId: string): PromptResponse => ({
    id: setId,
    entry_id: "entry",
    prompt_text: "Good?",
    response: "walk",
    prompt_group_id: setId,
  });
  const names = (list: Array<{ name: string }>) => list.map((s) => s.name);

  it("are those answered or picked for its weekday, the rest others", () => {
    const rows = [row("answered"), row("both")];

    const day = dayQuestions(rows, groups, DATE);

    expect(names(day.sets)).toEqual(["answered", "picked", "both"]);
    expect(names(day.others)).toEqual(["neither"]);
  });

  it("include one with an answer not saved yet", () => {
    const [key] = dayQuestions([], groups, DATE)
      .others.at(-1)!
      .questions.map((q) => q.key);

    const day = dayQuestions([], groups, DATE, [key!]);

    expect(names(day.sets)).toEqual(["picked", "both", "neither"]);
  });
});
