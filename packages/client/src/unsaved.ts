export function unsavedClipsLabel(count: number): string {
  return count === 1
    ? "1 voice note isn't saved"
    : `${count} voice notes aren't saved`;
}

export function savingClipsLabel(count: number): string {
  return count === 1
    ? "Saving 1 voice note..."
    : `Saving ${count} voice notes...`;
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
  clips: number,
): string {
  const label = unsavedLabel(hasText, hasChanges);
  if (clips === 0) {
    const pronoun = hasChanges ? "them" : "it";
    return `${label}. Lock and lose ${pronoun}?`;
  }

  if (label !== undefined) {
    const rest = hasText ? "Some text" : "Some changes";
    const subject = hasText && hasChanges ? "Some things" : rest;
    const notes = clips === 1 ? "1 voice note" : `${clips} voice notes`;
    return `${subject} and ${notes} aren't saved. Lock and lose them?`;
  }

  const pronoun = clips === 1 ? "it" : "them";
  return `${unsavedClipsLabel(clips)}. Lock and lose ${pronoun}?`;
}
