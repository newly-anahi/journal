// Guards Back: a dialog closed out of order loses what's under it.
import { expect, it, vi } from "vitest";

import { addOverlay, closeTop } from "../../ui-common/src/overlays";

it("closes the last opened first, past one removed in the middle", () => {
  const closed: string[] = [];
  const add = (name: string) => {
    const overlay = addOverlay(
      vi.fn(() => {
        closed.push(name);
        overlay.remove();
      }),
    );
    return overlay;
  };
  add("first");
  const second = add("second");
  add("third");

  second.remove();

  expect([closeTop(), closeTop(), closeTop()]).toEqual([true, true, false]);
  expect(closed).toEqual(["third", "first"]);
});
