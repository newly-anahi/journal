// Guards loading ahead: it reaches past what is on screen, so it must ask only
// for what's in reach, say nothing, and end on a Lock.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, type Entry, type Photo } from "./api";

// The notifications' composable reaches for the shared components.
vi.mock("@journal/ui-common", () => ({ hasOverlay: () => false }));
vi.mock("./api", () => {
  const list = () => ({ list: vi.fn() });

  return {
    api: {
      entry: list(),
      task: list(),
      habit: list(),
      notification: list(),
      events: list(),
      bucketList: list(),
      promptGroup: list(),
      prompt: list(),
      notes: list(),
      lessons: list(),
      weekNote: list(),
      promptResponse: { listForEntry: vi.fn() },
      recording: list(),
      photo: { list: vi.fn(), image: vi.fn() },
    },
  };
});

const SHARED = () => [
  api.task.list,
  api.habit.list,
  api.notification.list,
  api.events.list,
  api.bucketList.list,
  api.promptGroup.list,
  api.prompt.list,
  api.notes.list,
  api.lessons.list,
  api.weekNote.list,
];

// A page with its memory empty, and an entry on each day around the 10th.
const openPage = async () => {
  vi.resetModules();
  const ahead = await import("./loadAhead");
  const { useEntries } = await import("./composables/useEntries");
  const { forgetMemory } = await import("./memory");
  const tasks = (await import("./composables/useTasks")).useTasks();
  const bank = (await import("./composables/usePromptBank")).usePromptBank();
  await useEntries().loadEntries();

  return { ...ahead, forgetMemory, tasks, bank };
};

const DAY = { date: "2026-12-10", today: "2026-12-12" };

const finish = async (walk: Promise<void>) => {
  await vi.runAllTimersAsync();
  await walk;
};

const askedEntries = () => {
  return vi.mocked(api.photo.list).mock.calls.map(([id]) => id);
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetAllMocks();

  // The mock's functions outlive a reset of the modules.
  const { api: fresh } = await import("./api");
  const days = Array.from({ length: 20 }, (_, i) => i + 1);
  vi.mocked(fresh.entry.list).mockResolvedValue(
    days.map((day) => {
      const date = `2026-12-${String(day).padStart(2, "0")}`;
      return { id: `e${day}`, entry_date: date } as Entry;
    }),
  );
  SHARED().forEach((list) => vi.mocked(list).mockResolvedValue([]));
  vi.mocked(api.promptResponse.listForEntry).mockResolvedValue([]);
  vi.mocked(api.recording.list).mockResolvedValue([]);
  vi.mocked(api.photo.list).mockImplementation(async (entryId) => {
    return [{ id: `photo-${entryId}`, entry_id: entryId } as Photo];
  });
  vi.mocked(api.photo.image).mockResolvedValue(new Blob());
});

afterEach(() => {
  vi.useRealTimers();
});

describe("days in reach", () => {
  it("takes the nearest first, across a month, none to come", async () => {
    const { daysAround } = await openPage();

    const days = daysAround({ date: "2026-12-01", today: "2026-12-02" }, 3);

    expect(days).toEqual([
      "2026-11-30",
      "2026-12-02",
      "2026-11-29",
      "2026-11-28",
    ]);
  });

  it("loads lists three days each way and images one", async () => {
    const { loadAhead } = await openPage();

    await finish(loadAhead(DAY));

    // The 13th is to come, and the 10th is the screen's own.
    expect(askedEntries()).toEqual(["e9", "e11", "e8", "e12", "e7"]);
    expect(vi.mocked(api.photo.image).mock.calls).toEqual([
      ["photo-e9"],
      ["photo-e11"],
    ]);
  });

  it("asks only for what's missing once the day moves on", async () => {
    const { loadAhead } = await openPage();
    await finish(loadAhead(DAY));
    vi.mocked(api.photo.list).mockClear();
    vi.mocked(api.task.list).mockClear();

    await finish(loadAhead({ date: "2026-12-09", today: "2026-12-12" }));

    expect(askedEntries()).toEqual(["e10", "e6"]);
    expect(api.task.list).not.toHaveBeenCalled();
  });
});

describe("failing and locking", () => {
  it("says nothing of a list that failed, and goes on", async () => {
    vi.mocked(api.promptGroup.list).mockRejectedValue(new Error("broken"));
    const { loadAhead, bank } = await openPage();

    await finish(loadAhead());

    expect(bank.error.value).toBeNull();
    expect(api.weekNote.list).toHaveBeenCalled();
  });

  it("asks for a list once when a screen wants it meanwhile", async () => {
    const listed = Promise.withResolvers<[]>();
    vi.mocked(api.task.list).mockReturnValue(listed.promise);
    const { loadAhead, tasks } = await openPage();
    const walk = loadAhead();
    await vi.advanceTimersByTimeAsync(100);

    const opened = tasks.loadTasks();
    listed.resolve([]);
    await opened;
    await finish(walk);

    expect(api.task.list).toHaveBeenCalledTimes(1);
  });

  // Asked again, its older reply would drop a tick made meanwhile.
  it("leaves a list a screen loaded during the wait", async () => {
    const { loadAhead, tasks } = await openPage();
    const walk = loadAhead();

    await tasks.loadTasks();
    await finish(walk);

    expect(api.task.list).toHaveBeenCalledTimes(1);
  });

  it("asks for nothing more after a Lock", async () => {
    const listed = Promise.withResolvers<[]>();
    vi.mocked(api.task.list).mockReturnValue(listed.promise);
    const { loadAhead, forgetMemory } = await openPage();
    const walk = loadAhead(DAY);
    await vi.advanceTimersByTimeAsync(100);

    forgetMemory();
    listed.resolve([]);
    await finish(walk);

    expect(api.habit.list).not.toHaveBeenCalled();
    expect(api.photo.list).not.toHaveBeenCalled();
  });
});
