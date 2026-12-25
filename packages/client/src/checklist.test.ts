// Guards a stored checklist: one misread as empty would be saved over.
import { describe, expect, it } from "vitest";
import { parseChecklist, serializeChecklist } from "./checklist";

describe("checklist", () => {
  it("reads back what it wrote", () => {
    const items = [
      { text: "milk", done: true },
      { text: 'eggs, "large"', done: false },
    ];

    expect(parseChecklist(serializeChecklist(items))).toEqual(items);
  });

  it.each(["", "milk", "{}", "null", '["milk"]', '[{"text":"milk"}]'])(
    "refuses %j",
    (value) => {
      expect(() => parseChecklist(value)).toThrow("Unreadable checklist");
    },
  );
});
