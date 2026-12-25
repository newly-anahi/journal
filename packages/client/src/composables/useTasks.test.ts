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
  created_at: "2026-11-01T00:00:00.000Z",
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
