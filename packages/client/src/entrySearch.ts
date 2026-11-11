type Searchable = { name: string; body: string | null };

/** Lowercased, accents stripped: "Café" and "cafe" normalize the same. */
export const normalizeText = (text: string): string => {
  return text
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();
};

/** The entries whose name or body contains the query; a blank query keeps them all. */
export const filterEntries = <T extends Searchable>(
  entries: T[],
  query: string,
): T[] => {
  const needle = normalizeText(query.trim());
  if (needle === "") return entries;

  return entries.filter((entry) => {
    const haystack = normalizeText(`${entry.name}\n${entry.body ?? ""}`);
    return haystack.includes(needle);
  });
};
