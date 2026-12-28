/** The five places of Lists, in the order shown. */
export const LIST_PLACES = [
  { value: "todos", label: "Todos" },
  { value: "habits", label: "Habits" },
  { value: "bucket", label: "Bucket" },
  { value: "questions", label: "Questions" },
  { value: "notes", label: "Notes" },
] as const;

export type ListLabel = (typeof LIST_PLACES)[number]["label"];
