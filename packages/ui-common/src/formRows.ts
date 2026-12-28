import type { Component } from "vue";

/** One thing a form can hold, shown by `FormRows` as a row or an add button. */
export type FormRowSpec = {
  /** Names its slots, and what it emits. */
  key: string;
  label: string;
  icon: Component;
  /** What's set, in words. "" for not set. */
  value: string;
  /** What keeps the form from saving: said in the row, which stays open. */
  problem?: string;
  /** The value is cut after one line, not two. */
  oneLine?: boolean;
  /** Open from the start, when set. */
  startsOpen?: boolean;
  /** Always a row, with no "Remove". */
  stays?: boolean;
  /**
   * The row is its own control: its slot stands beside its icon, never opened
   * or closed. One that isn't `stays` has a cross that removes it.
   */
  inPlace?: boolean;
  /** Given, the row doesn't open: it holds a switch, on or off. */
  on?: boolean;
};
