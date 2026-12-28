import { type FormRowSpec, isRowShown } from "@journal/ui-common/formRows";
import { describe, expect, it } from "vitest";

const row = (spec: Partial<FormRowSpec>): FormRowSpec => {
  return { key: "location", label: "Location", icon: {}, value: "", ...spec };
};
const none = new Set<string>();
const had = new Set(["location"]);

describe("isRowShown", () => {
  it("shows a set one", () => {
    expect(isRowShown(row({ value: "Home" }), none)).toBe(true);
  });

  it("leaves an unset one to its option", () => {
    expect(isRowShown(row({}), none)).toBe(false);
  });

  it("keeps one emptied", () => {
    expect(isRowShown(row({}), had)).toBe(true);
  });

  it("lets a removable one go once unset", () => {
    expect(isRowShown(row({ removable: true }), had)).toBe(false);
    expect(isRowShown(row({ removable: true, value: "1 PM" }), none)).toBe(
      true,
    );
  });

  it("shows one with no option, or with a problem", () => {
    expect(isRowShown(row({ stays: true }), none)).toBe(true);
    expect(isRowShown(row({ problem: "Pick one" }), none)).toBe(true);
  });
});
