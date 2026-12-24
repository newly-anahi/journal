// Guards the wait after "Turn on Tailscale": stuck on "Connecting..." or giving
// up before the VPN is up both leave the owner at a dead end.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../api";
import { useConnection } from "./useConnection";

vi.mock("../api", () => ({ api: { health: vi.fn() } }));
vi.mock("../shell", () => ({ connectTailscale: async () => {} }));

const health = vi.mocked(api.health);
const { connecting, gaveUp, turnOnTailscale } = useConnection();

beforeEach(() => {
  vi.useFakeTimers();
  health.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("turnOnTailscale", () => {
  it("keeps checking until the server answers", async () => {
    health.mockRejectedValueOnce(new Error("down")).mockResolvedValue();

    const attempt = turnOnTailscale();
    await vi.advanceTimersByTimeAsync(2000);
    expect(connecting.value).toBe(true);

    await vi.advanceTimersByTimeAsync(2000);
    await attempt;

    expect(health).toHaveBeenCalledTimes(2);
    expect(connecting.value).toBe(false);
    expect(gaveUp.value).toBe(false);
  });

  it("gives up after about 30 seconds", async () => {
    health.mockRejectedValue(new Error("down"));

    const attempt = turnOnTailscale();
    await vi.advanceTimersByTimeAsync(30_000);
    await attempt;

    expect(connecting.value).toBe(false);
    expect(gaveUp.value).toBe(true);
  });
});
