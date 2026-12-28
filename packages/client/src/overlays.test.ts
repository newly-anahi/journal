// Guards Back: a dialog closed out of order loses what's under it.
// And a tapped notification: leaving under an open dialog loses typing.
import { expect, it, vi } from "vitest";

import { addOverlay, closeTop, whenClear } from "../../ui-common/src/overlays";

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

it("waits for the last one, one opened in its place included", async () => {
  const run = vi.fn();
  const first = addOverlay(vi.fn());
  whenClear(run);

  first.remove();
  const next = addOverlay(vi.fn());
  await Promise.resolve();
  expect(run).not.toHaveBeenCalled();

  next.remove();
  await Promise.resolve();
  expect(run).toHaveBeenCalledOnce();
});
