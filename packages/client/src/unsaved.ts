export function unsavedClipsLabel(count: number): string {
  return count === 1
    ? "1 voice note isn't saved"
    : `${count} voice notes aren't saved`;
}
