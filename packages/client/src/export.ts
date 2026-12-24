import { DateTime } from "luxon";

import { api, type Entry, type PromptResponse } from "./api";
import { formatDisplayDate } from "./dates";
import { download } from "./download";

// The server only holds ciphertext, so markdown is built here from decrypted
// data and saved as a file.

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

const toMarkdownBlob = (text: string): Blob => {
  return new Blob([text], { type: "text/markdown;charset=utf-8" });
};

export const downloadEntryMarkdown = async (entry: Entry): Promise<void> => {
  const responses = await api.promptResponse.listForEntry(entry.id);

  await download(
    `${entry.entry_date}-${slugify(entry.name)}.md`,
    toMarkdownBlob(entryToMarkdown(entry, responses)),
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
  const markdown = blocks.join("\n\n---\n\n") + "\n";

  await download(`journal-export-${today}.md`, toMarkdownBlob(markdown));
};
