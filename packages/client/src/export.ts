import { DateTime } from "luxon";

import { api, type Entry, type PromptResponse } from "./api";
import { formatDisplayDate } from "./dates";

// The server only holds ciphertext, so markdown is built here from decrypted
// data and handed to the browser as a Blob download.

// Safari can cancel a download whose object URL is revoked right after the click.
const REVOKE_URL_DELAY_MS = 60_000;

const slugify = (text: string): string => {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug === "" ? "entry" : slug;
};

const entrySections = (
  entry: Entry,
  responses: PromptResponse[],
  headingLevel: number,
): string[] => {
  const heading = "#".repeat(headingLevel);
  const sections = [
    `${heading} ${entry.name}`,
    `*${formatDisplayDate(entry.entry_date)}*`,
  ];

  if ((entry.body ?? "") !== "") sections.push(entry.body ?? "");

  if (responses.length > 0) {
    sections.push(`${heading}# Prompts`);
    for (const response of responses) {
      sections.push(
        `**${response.prompt_text}**\n\n${response.response ?? "_Not answered_"}`,
      );
    }
  }

  return sections;
};

const entryToMarkdown = (entry: Entry, responses: PromptResponse[]): string => {
  return entrySections(entry, responses, 1).join("\n\n") + "\n";
};

const download = (filename: string, text: string): void => {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), REVOKE_URL_DELAY_MS);
};

export const downloadEntryMarkdown = async (entry: Entry): Promise<void> => {
  const responses = await api.promptResponse.listForEntry(entry.id);

  download(
    `${entry.entry_date}-${slugify(entry.name)}.md`,
    entryToMarkdown(entry, responses),
  );
};

/**
 * One decrypted markdown file with every entry's text and prompt answers,
 * oldest first. Leaves out recordings, tasks, the bucket list, tags and prompt
 * groups, so it is not a full backup.
 */
export const downloadEntriesMarkdown = async (): Promise<void> => {
  const entries = await api.entry.list();
  const oldestFirst = entries.sort((a, b) =>
    a.entry_date.localeCompare(b.entry_date),
  );

  const blocks = await Promise.all(
    oldestFirst.map(async (entry) => {
      const responses = await api.promptResponse.listForEntry(entry.id);
      return entrySections(entry, responses, 1).join("\n\n");
    }),
  );

  const today = DateTime.now().toISODate();
  download(`journal-export-${today}.md`, blocks.join("\n\n---\n\n") + "\n");
};
