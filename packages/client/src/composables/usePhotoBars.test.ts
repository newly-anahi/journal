// Guards the bars over the open photo: gone to fingers and focus while it's
// zoomed, and the photo's room doesn't change under a zoom.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";

import { usePhotoBars } from "./usePhotoBars";

let resized = () => {};
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("usePhotoBars", () => {
  it("leaves the taller bar's height, and holds it while they're gone", async () => {
    const bar = (offsetHeight: number) => ({ offsetHeight }) as HTMLElement;
    const foot = { offsetHeight: 60 };
    const isZoomed = ref(false);
    const scope = effectScope();
    const bars = scope.run(() =>
      usePhotoBars([ref(bar(52)), ref(foot as HTMLElement)], isZoomed),
    )!;
    await nextTick();
    expect(bars.room.value).toBe(60);
    expect(bars.barProps.value).toEqual({ inert: false });

    isZoomed.value = true;
    await nextTick();
    expect(bars.barProps.value).toEqual({ inert: true });
    // An error came meanwhile.
    foot.offsetHeight = 100;
    resized();
    expect(bars.room.value).toBe(60);

    isZoomed.value = false;
    await nextTick();
    expect(bars.barProps.value).toEqual({ inert: false });
    expect(bars.room.value).toBe(100);
    scope.stop();
  });
});
