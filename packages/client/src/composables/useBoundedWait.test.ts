// Guards how long a day waits: one that never ends shows headings only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";

import { useBoundedWait } from "./useBoundedWait";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const wait = (isReady: () => boolean) => {
  const done = vi.fn();
  const scope = effectScope();
  scope.run(() => useBoundedWait(isReady, 1000, done));

  return { done, scope };
};

describe("useBoundedWait", () => {
  it("gives up at the limit, once", async () => {
    const isReady = ref(false);
    const { done } = wait(() => isReady.value);

    await vi.advanceTimersByTimeAsync(999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledOnce();

    isReady.value = true;
    await nextTick();
    expect(done).toHaveBeenCalledOnce();
  });

  it("is done as soon as it's ready", async () => {
    const isReady = ref(false);
    const { done } = wait(() => isReady.value);

    isReady.value = true;
    await nextTick();
    expect(done).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toHaveBeenCalledOnce();
  });

  it("says nothing once its screen is gone", async () => {
    const { done, scope } = wait(() => false);

    scope.stop();
    await vi.advanceTimersByTimeAsync(1000);

    expect(done).not.toHaveBeenCalled();
  });
});
