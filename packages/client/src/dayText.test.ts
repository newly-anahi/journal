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
  const entry = { id: date, entry_date: date, name: date, body };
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
  vi.mocked(api.entry.update).mockImplementation(async (id, body) =>
    written(id, body.body ?? null),
  );
  await loadEntries();
});

describe("a day's typed text", () => {
  it("goes under what was written elsewhere, once", async () => {
    written("2026-12-01", "laptop");

    typeDayText("2026-12-01", "phone");
    await dayDrafts.flush("2026-12-01");
    expect(dayDrafts.get("2026-12-01")).toBe("laptop\n\nphone");

    await dayDrafts.flush("2026-12-01");
    typeDayText("2026-12-01", "laptop\n\nphone more");
    await dayDrafts.flush("2026-12-01");

    expect(stored("2026-12-01")).toBe("laptop\n\nphone more");
    expect(dayDrafts.get("2026-12-01")).toBeUndefined();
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

    typeDayText("2026-12-05", "laptop more");
    await dayDrafts.flush("2026-12-05");

    expect(stored("2026-12-05")).toBe("laptop more");
  });
});
