// Guards the widgets' names against a session that ran out: they go once the
// server says so, and only then, and a login brings them back.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../api";
import { getDek } from "../keyStore";
import { saveWidgetCopy } from "../shell";
import { useAuth } from "./useAuth";

const phone = vi.hoisted(() => ({ save: vi.fn(), remove: vi.fn() }));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => true,
    isPluginAvailable: () => true,
  },
  registerPlugin: () => phone,
}));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: {} }));
vi.mock("../api", () => ({ api: { auth: { status: vi.fn() } } }));
vi.mock("../keyStore", () => ({ getDek: vi.fn() }));

const { loadStatus } = useAuth();

const signedIn = (is: boolean) => {
  vi.mocked(api.auth.status).mockResolvedValue({ setUp: true, signedIn: is });
};

beforeEach(() => {
  vi.resetAllMocks();
  const dek = {} as Awaited<ReturnType<typeof getDek>>;
  vi.mocked(getDek).mockResolvedValue(dek);
});

describe("loadStatus", () => {
  it("takes names off the widgets signed out, and a login writes again", async () => {
    signedIn(false);
    await loadStatus();
    await vi.waitFor(() => expect(phone.remove).toHaveBeenCalledTimes(1));

    signedIn(true);
    await loadStatus();
    await saveWidgetCopy("copy");

    expect(phone.remove).toHaveBeenCalledTimes(1);
    expect(phone.save).toHaveBeenCalledExactlyOnceWith({ copy: "copy" });
  });

  it("takes them off with the key gone", async () => {
    signedIn(true);
    vi.mocked(getDek).mockResolvedValue(undefined);
    await loadStatus();

    await vi.waitFor(() => expect(phone.remove).toHaveBeenCalledTimes(1));
  });

  it("leaves them when the server doesn't answer", async () => {
    vi.mocked(api.auth.status).mockRejectedValue(new Error("offline"));
    await expect(loadStatus()).rejects.toThrow("offline");
    // After anything queued before it.
    await saveWidgetCopy("copy");

    expect(phone.remove).not.toHaveBeenCalled();
  });
});
