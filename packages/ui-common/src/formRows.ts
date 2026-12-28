import type { Component } from "vue";

/** One thing a form can hold, shown by `FormRows`. */
export type FormRowSpec = {
  /** Names its slots, and what it emits. */
  key: string;
  label: string;
  /** Its word as an option, where `label` is too long. */
  short?: string;
  icon: Component;
  /** What's set, in words. "" for not set. */
  value: string;
  /** What keeps the form from saving: said in the row, which stays open. */
  problem?: string;
  /** Never an option: its row is there whenever it's listed. */
  stays?: boolean;
  /** Its slot stands beside its icon, never opened or closed. */
  inPlace?: boolean;
  /** It has a cross, and its row goes once it's unset. */
  removable?: boolean;
  /** Given, the row doesn't open: it holds a switch, on or off. */
  on?: boolean;
};

/** Whether an optional row is shown. `had` holds the keys of those once set. */
export const isRowShown = (row: FormRowSpec, had: Set<string>): boolean => {
  const isHere = row.stays === true || row.problem !== undefined;
  if (isHere || row.value !== "") return true;

  return row.removable !== true && had.has(row.key);
};
