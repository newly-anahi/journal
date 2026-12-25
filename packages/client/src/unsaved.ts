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

/** What Lock asks, for text or voice notes the server doesn't have. Needs at least one of them. */
export function unsavedLockQuestion(hasText: boolean, clips: number): string {
  if (clips === 0) return "Some text isn't saved. Lock and lose it?";

  if (hasText) {
    const notes = clips === 1 ? "1 voice note" : `${clips} voice notes`;
    return `Some text and ${notes} aren't saved. Lock and lose them?`;
  }

  const pronoun = clips === 1 ? "it" : "them";
  return `${unsavedClipsLabel(clips)}. Lock and lose ${pronoun}?`;
}
