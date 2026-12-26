// Guards a day's typed diary: text doubled or saved over shows no error.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, type Entry } from "./api";
import { useEntries } from "./composables/useEntries";
import { dayDrafts, typeDayText } from "./dayText";

vi.mock("./api", () => ({
  api: { entry: { list: vi.fn(), create: vi.fn(), update: vi.fn() } },
}));

const { loadEntries } = useEntries();

// What the server holds, by date.
let server: Map<string, Entry>;

const written = (date: string, body: string | null): Entry => {
  const entry = {
    id: date,
    entry_date: date,
    name: date,
    body,
    favorite: false,
    has_answer_or_recording: false,
  };
  server.set(date, entry);
  return entry;
};

const stored = (date: string) => server.get(date)?.body;

beforeEach(async () => {
  vi.resetAllMocks();
  server = new Map();
  vi.mocked(api.entry.list).mockImplementation(async () => [
    ...server.values(),
  ]);
  vi.mocked(api.entry.create).mockImplementation(
    async ({ entry_date }) =>
      server.get(entry_date) ?? written(entry_date, null),
  );
  vi.mocked(api.entry.update).mockImplementation(async (id, body) => {
    const entry = { ...server.get(id)!, ...body };
    server.set(id, entry);
    return entry;
  });
  await loadEntries();
});

describe("a day's typed text", () => {
  it("goes under what was written elsewhere, once", async () => {
    written("2026-12-01", "laptop");

    typeDayText("2026-12-01", "phone");
    await dayDrafts.flush("2026-12-01");
    expect(dayDrafts.get("2026-12-01")).toBe("laptop\n\nphone");

    await dayDrafts.flush("2026-12-01");
    const shown = stored("2026-12-01");
    typeDayText("2026-12-01", "laptop\n\nphone more", shown);
    await dayDrafts.flush("2026-12-01");

    expect(stored("2026-12-01")).toBe("laptop\n\nphone more");
    expect(dayDrafts.get("2026-12-01")).toBeUndefined();
  });

  it("goes under text a listed, blank entry got elsewhere", async () => {
    const entry = written("2026-12-06", null);
    await loadEntries();
    server.set("2026-12-06", { ...entry, name: "renamed", body: "laptop" });

    typeDayText("2026-12-06", "phone");
    await dayDrafts.flush("2026-12-06");
    await dayDrafts.flush("2026-12-06");

    expect(server.get("2026-12-06")).toMatchObject({
      name: "renamed",
      body: "laptop\n\nphone",
    });
  });

  it("keeps what another device added under a box that showed text", async () => {
    const entry = written("2026-12-07", "A");
    await loadEntries();
    server.set("2026-12-07", { ...entry, body: "A plus laptop" });

    typeDayText("2026-12-07", "A x", "A");
    await dayDrafts.flush("2026-12-07");
    await dayDrafts.flush("2026-12-07");

    expect(stored("2026-12-07")).toBe("A x plus laptop");
  });

  it("makes a new page on its day when the listed one moved", async () => {
    const entry = written("2026-12-08", "moved");
    await loadEntries();
    server.delete("2026-12-08");
    server.set("2026-12-08", { ...entry, entry_date: "2026-12-09" });
    vi.mocked(api.entry.create).mockImplementation(async ({ entry_date }) => {
      const made = {
        id: "new",
        entry_date,
        name: "",
        body: null,
        favorite: false,
        has_answer_or_recording: false,
      };
      server.set("new", made);
      return made;
    });

    typeDayText("2026-12-08", "moved and more", "moved");
    await dayDrafts.flush("2026-12-08");

    expect(server.get("new")?.body).toBe("moved and more");
    expect(server.get("2026-12-08")).toMatchObject({
      entry_date: "2026-12-09",
      body: "moved",
    });
  });

  it("keeps what is typed during the merge", async () => {
    const created = Promise.withResolvers<Entry>();
    vi.mocked(api.entry.create).mockReturnValue(created.promise);

    typeDayText("2026-12-02", "pho");
    const saving = dayDrafts.flush("2026-12-02");
    await vi.waitFor(() => expect(api.entry.create).toHaveBeenCalled());
    typeDayText("2026-12-02", "phone");
    created.resolve(written("2026-12-02", "laptop"));
    await saving;
    await dayDrafts.flush("2026-12-02");

    expect(stored("2026-12-02")).toBe("laptop\n\nphone");
  });

  it("is saved as typed when a clip made the entry first", async () => {
    typeDayText("2026-12-03", "phone");
    await useEntries().ensureEntry("2026-12-03");
    await dayDrafts.flush("2026-12-03");

    expect(stored("2026-12-03")).toBe("phone");
  });

  it("makes no entry while blank", async () => {
    typeDayText("2026-12-04", "  ");
    await dayDrafts.flush("2026-12-04");

    expect(api.entry.create).not.toHaveBeenCalled();
  });

  it("is not merged with itself after being erased once", async () => {
    typeDayText("2026-12-05", "a");
    typeDayText("2026-12-05", "");
    written("2026-12-05", "laptop");
    await loadEntries();

    typeDayText("2026-12-05", "laptop more", "laptop");
    await dayDrafts.flush("2026-12-05");

    expect(stored("2026-12-05")).toBe("laptop more");
  });
});
