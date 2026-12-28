// Guards a todo's edit: a save and a tick still waiting must not undo each other.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, type Task, type UpdateTaskBody } from "../api";
import { markReachable } from "../connection";
import { taskChanges, useTasks } from "./useTasks";

vi.mock("../api", () => ({
  api: { task: { list: vi.fn(), update: vi.fn() } },
}));

const { loadTasks, latestTask, saveTask, changeTask } = useTasks();

const task: Task = {
  id: "a",
  text: "walk",
  done_date: null,
  planned_date: null,
  description: null,
  location: null,
  checklist: [],
  repeat: null,
  timing: null,
  number: 1,
  created_at: "2026-11-01T00:00:00.000Z",
};

const weekly: Task = {
  ...task,
  checklist: [{ text: "keys", done: true }],
  repeat: { every: 1, unit: "week", on: null },
};

const reply = async (_id: string, body: UpdateTaskBody) => {
  return { ...task, ...body } as Task;
};

beforeEach(async () => {
  vi.useFakeTimers();
  markReachable();
  taskChanges.discard("a");
  vi.mocked(api.task.update).mockReset().mockImplementation(reply);
  vi.mocked(api.task.list).mockResolvedValue([task]);
  await loadTasks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a tick on a repeating todo", () => {
  const tick = { done_date: "2026-11-02" };
  const unticked = [{ text: "keys", done: false }];

  beforeEach(async () => {
    vi.mocked(api.task.list).mockResolvedValue([weekly]);
    vi.mocked(api.task.update).mockImplementation(async (_id, body) => {
      return { ...weekly, ...body } as Task;
    });
    await loadTasks();
  });

  it("sends the next checklist unticked, and lists the next one", async () => {
    const next = { ...weekly, id: "b", checklist: unticked };
    vi.mocked(api.task.list).mockResolvedValue([weekly, next]);

    await changeTask("a", tick);
    await vi.advanceTimersByTimeAsync(0);

    expect(api.task.update).toHaveBeenLastCalledWith("a", {
      ...tick,
      next_checklist: unticked,
    });
    expect(useTasks().tasks.value.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("unticks the checklist saved along with the tick", async () => {
    const checklist = [{ text: "wallet", done: true }];

    await saveTask("a", { ...tick, checklist });

    expect(api.task.update).toHaveBeenLastCalledWith("a", {
      ...tick,
      checklist,
      next_checklist: [{ text: "wallet", done: false }],
    });
  });

  it("stays saved when the reload fails", async () => {
    vi.mocked(api.task.list).mockRejectedValue(new Error("offline"));

    expect(await changeTask("a", tick)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
  });

  it("drops the next one from the list on an untick", async () => {
    vi.mocked(api.task.list).mockResolvedValue([weekly]);
    useTasks().tasks.value.push({ ...weekly, id: "b" });

    await changeTask("a", { done_date: null });
    await vi.advanceTimersByTimeAsync(0);

    expect(useTasks().tasks.value.map((t) => t.id)).toEqual(["a"]);
  });
});

describe("saveTask", () => {
  it("sends a failed tick and the change together", async () => {
    vi.mocked(api.task.update).mockRejectedValueOnce(new Error("offline"));
    await changeTask("a", { done_date: "2026-11-02" });
    expect(latestTask(task).done_date).toBe("2026-11-02");

    await saveTask("a", { text: "run" });

    expect(api.task.update).toHaveBeenLastCalledWith("a", {
      done_date: "2026-11-02",
      text: "run",
    });
    expect(taskChanges.get("a")).toBeUndefined();
  });

  it("keeps only the tick after a failed save", async () => {
    vi.mocked(api.task.update)
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"));
    await changeTask("a", { done_date: "2026-11-02" });
    await expect(saveTask("a", { text: "run" })).rejects.toThrow("offline");

    await taskChanges.flush("a");

    expect(api.task.update).toHaveBeenLastCalledWith("a", {
      done_date: "2026-11-02",
    });
  });

  it("ends with both after a save over a tick on its way", async () => {
    let finishTick = () => {};
    vi.mocked(api.task.update).mockImplementationOnce((id, body) => {
      return new Promise((resolve) => {
        finishTick = () => resolve(reply(id, body));
      });
    });
    const ticked = changeTask("a", { done_date: "2026-11-02" });
    await vi.advanceTimersByTimeAsync(0);

    const saved = saveTask("a", { text: "run" });
    finishTick();
    await Promise.all([ticked, saved]);

    expect(api.task.update).toHaveBeenLastCalledWith("a", {
      done_date: "2026-11-02",
      text: "run",
    });
  });
});
