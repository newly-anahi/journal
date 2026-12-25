import { createDrafts } from "./drafts";

// What a draft may replace unseen: what its box showed, then what was sent.
type Shown = { texts: string[]; due: boolean };

// The two put together, or undefined when `typed` can replace `stored`.
const merge = (
  seen: string[],
  stored: string,
  typed: string,
): string | undefined => {
  if (stored.trim() === "" || stored === typed || seen.includes(stored)) {
    return undefined;
  }

  // Only added to at the end: just that part goes after the typed text.
  const starts = seen.filter(
    (text) => text.trim() !== "" && stored.startsWith(text),
  );
  if (starts.length > 0) {
    const longest = Math.max(...starts.map((text) => text.length));
    return typed + stored.slice(longest);
  }

  return typed.trim() === "" ? stored : `${stored}\n\n${typed}`;
};

/**
 * Drafts of texts another device can change too. Write through `type`. A
 * draft's first save reads the stored text, and keeps what was added there
 * since its box showed it. `read` resolving to undefined drops the draft.
 */
export const createTextDrafts = (
  read: (key: string) => Promise<string | undefined>,
  write: (key: string, text: string) => Promise<unknown>,
) => {
  const shown = new Map<string, Shown>();

  const drafts = createDrafts<string>(async (key) => {
    const box = shown.get(key);
    if (box?.due) {
      const stored = await read(key);
      // Erased while it was read.
      const typed = drafts.get(key);
      if (typed === undefined) return;
      if (stored === undefined) return discard(key);

      const merged = merge(box.texts, stored, typed);
      if (merged !== undefined) {
        // Nothing typed to add.
        if (merged === stored) return discard(key);

        box.texts = [stored];
        // The scheduled save sends the two together.
        drafts.schedule(key, merged);
        return;
      }
    }

    const text = drafts.get(key);
    if (text === undefined) return;

    // A reply can be lost after the server stored the text.
    box?.texts.push(text);
    try {
      await write(key, text);
    } catch (e) {
      if (box) box.due = true;
      throw e;
    }
    if (box) Object.assign(box, { texts: [text], due: false });
  });

  const discard = (key: string): void => {
    drafts.discard(key);
    shown.delete(key);
  };

  /** `shownText` is the stored text the box has, `""` for none. */
  const type = (key: string, text: string, shownText: string): void => {
    // With a draft, the box shows that and not the stored text.
    if (drafts.get(key) === undefined) {
      shown.set(key, { texts: [shownText], due: true });
    }

    drafts.schedule(key, text);
  };

  return { ...drafts, discard, type };
};

export type TextDrafts = ReturnType<typeof createTextDrafts>;
