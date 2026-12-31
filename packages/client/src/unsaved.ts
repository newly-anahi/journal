/** How many voice notes and photos. */
export type FileCounts = { notes: number; photos: number };

/** "2 voice notes", "1 photo": only what there is any of. */
export function namedFiles({ notes, photos }: FileCounts): string[] {
  const named = (count: number, one: string) =>
    count === 0 ? [] : [`${count} ${one}${count === 1 ? "" : "s"}`];

  return [...named(notes, "voice note"), ...named(photos, "photo")];
}

const isOne = ({ notes, photos }: FileCounts): boolean => {
  return notes + photos === 1;
};

export function unsavedFilesLabel(counts: FileCounts): string {
  const verb = isOne(counts) ? "isn't" : "aren't";

  return `${namedFiles(counts).join(" and ")} ${verb} saved`;
}

export function savingFilesLabel(counts: FileCounts): string {
  return `Saving ${namedFiles(counts).join(" and ")}...`;
}

/** What of the typed text and the changes isn't saved, undefined when neither. */
export function unsavedLabel(
  text: boolean,
  changes: boolean,
): string | undefined {
  if (text && changes) return "Some things aren't saved";
  if (text) return "Some text isn't saved";

  return changes ? "Some changes aren't saved" : undefined;
}

/** What Lock asks, for what the server doesn't have. Needs something unsaved. */
export function unsavedLockQuestion(
  hasText: boolean,
  hasChanges: boolean,
  counts: FileCounts,
  isUncounted = false,
): string {
  const label = unsavedLabel(hasText, hasChanges);
  if (isUncounted) {
    const unchecked =
      "Some voice notes and photos may not be saved. Lock and lose them?";
    return label === undefined ? unchecked : `${label}. ${unchecked}`;
  }

  const files = namedFiles(counts);
  if (files.length === 0) {
    const pronoun = hasChanges ? "them" : "it";
    return `${label}. Lock and lose ${pronoun}?`;
  }

  if (label !== undefined) {
    const rest = hasText ? "Some text" : "Some changes";
    const subject = hasText && hasChanges ? "Some things" : rest;
    const all = [subject, ...files];
    const listed = `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
    return `${listed} aren't saved. Lock and lose them?`;
  }

  const pronoun = isOne(counts) ? "it" : "them";
  return `${unsavedFilesLabel(counts)}. Lock and lose ${pronoun}?`;
}
