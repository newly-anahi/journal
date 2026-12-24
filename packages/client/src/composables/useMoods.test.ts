// Guards the face on screen: after quick taps or a failed save it must match
// what the server holds, or a wrong mood stays up with no error.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { useMoods } from "./useMoods";

vi.mock("../api", () => ({
  api: { mood: { list: vi.fn(), set: vi.fn(), clear: vi.fn() } },
}));

const { moods, setMood } = useMoods();

describe("useMoods", () => {
  beforeEach(() => {
    vi.mocked(api.mood.set).mockReset();
  });

  it("goes back to the saved mood when a save fails", async () => {
    await setMood("2026-12-01", 4);
    vi.mocked(api.mood.set).mockRejectedValueOnce(new Error("offline"));

    const failing = setMood("2026-12-01", 1);
    expect(moods.value.get("2026-12-01")).toBe(1);

    await expect(failing).rejects.toThrow("offline");
    expect(moods.value.get("2026-12-01")).toBe(4);
  });

  it("keeps the last tap when an earlier one fails", async () => {
    vi.mocked(api.mood.set).mockRejectedValueOnce(new Error("offline"));

    const first = setMood("2026-12-02", 1);
    const second = setMood("2026-12-02", 5);

    await Promise.all([first, second]);
    expect(moods.value.get("2026-12-02")).toBe(5);
  });
});
