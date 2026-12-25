export type ChecklistItem = { text: string; done: boolean };

const isItem = (value: unknown): value is ChecklistItem => {
  if (typeof value !== "object" || value === null) return false;
  if (!("text" in value) || !("done" in value)) return false;

  return typeof value.text === "string" && typeof value.done === "boolean";
};

/** The items in a decrypted checklist value. Anything else throws. */
export const parseChecklist = (value: string): ChecklistItem[] => {
  let items: unknown;
  try {
    items = JSON.parse(value);
  } catch (e) {
    throw new Error("Unreadable checklist", { cause: e });
  }

  if (!Array.isArray(items) || !items.every(isItem)) {
    throw new Error("Unreadable checklist");
  }
  return items;
};

export const serializeChecklist = (items: ChecklistItem[]): string => {
  return JSON.stringify(items);
};
