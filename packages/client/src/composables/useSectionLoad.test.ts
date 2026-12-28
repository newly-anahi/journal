// Guards a list asked for again over what shows: the late answer undoes a tick.
import { describe, expect, it, vi } from "vitest";
import { createApp, effectScope, nextTick, ref } from "vue";

import { pageKey } from "./usePage";
import { useSectionLoad } from "./useSectionLoad";

// A section on a page standing by, its list not in.
const standing = () => {
  const arrived = ref(false);
  const loaded = ref(false);
  const run = vi.fn(async () => {});
  const app = createApp({});
  app.provide(pageKey, { arrived, name: null, setIn: () => {} });
  app.runWithContext(() =>
    effectScope().run(() => useSectionLoad(loaded, run, () => {})),
  );

  return { arrived, loaded, run };
};

describe("useSectionLoad", () => {
  it("loads as the page arrives, and not before", async () => {
    const section = standing();
    expect(section.run).not.toHaveBeenCalled();

    section.arrived.value = true;
    await nextTick();

    expect(section.run).toHaveBeenCalledTimes(1);
  });

  it("asks for nothing that came in while the page stood by", async () => {
    const section = standing();
    section.loaded.value = true;

    section.arrived.value = true;
    await nextTick();

    expect(section.run).not.toHaveBeenCalled();
  });
});
