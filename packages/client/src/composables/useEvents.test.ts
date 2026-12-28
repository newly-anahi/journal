// Guards a save or a delete undone by a slower answer: the event goes, or comes
// back, with no error.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { JournalEvent } from "../api";

const server = vi.hoisted(() => ({
  list: vi.fn(),
  // Each write the server got, in order.
  log: [] as string[],
}));

vi.mock("../api", () => ({
  api: {
    events: {
      list: server.list,
      save: async (id: string, body: object) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        server.log.push(`save ${id}`);

        return { ...body, id, number: 1 };
      },
      remove: async (id: string) => {
        server.log.push(`remove ${id}`);
      },
    },
  },
}));

const body = {
  name: "Dentist",
  description: null,
  location: null,
  start_date: "2026-12-24",
  end_date: null,
  time: "09:00",
  minutes: 60,
  notify_minutes: 0,
  repeat: null,
  until_date: null,
  skipped_dates: [],
};
const stored = (id: string): JournalEvent => ({ ...body, id, number: 1 });

// A page load: the module's list starts over.
const openPage = async () => {
  vi.resetModules();
  const { useEvents } = await import("./useEvents");

  return useEvents();
};

beforeEach(() => {
  server.list.mockReset();
  server.log = [];
});

describe("useEvents", () => {
  it("keeps what was saved and deleted while the first load was out", async () => {
    let reply: (listed: JournalEvent[]) => void = () => {};
    server.list.mockImplementation(
      () => new Promise((resolve) => (reply = resolve)),
    );
    const { events, loadEvents, saveEvent, removeEvent } = await openPage();
    const loading = loadEvents();

    await saveEvent("new", body);
    await saveEvent("dropped", body);
    await removeEvent("dropped");
    // Answered from between the last two.
    reply([stored("old"), stored("dropped")]);
    await loading;

    expect(events.value.map((event) => event.id)).toEqual(["old", "new"]);
  });

  it("sends one block's save and delete in order", async () => {
    const { events, saveEvent, removeEvent } = await openPage();

    await Promise.all([saveEvent("a", body), removeEvent("a")]);

    expect(server.log).toEqual(["save a", "remove a"]);
    expect(events.value).toEqual([]);
  });
});
