// The remembered question-group choice is one localStorage string: group ids
// joined by commas (ids are uuids, so they hold no comma).

/** The group ids in a remembered selection string. */
export const decodeSelection = (stored: string): string[] => {
  return stored === "" ? [] : stored.split(",");
};

/** The string a selection is remembered as. */
export const encodeSelection = (ids: string[]): string => {
  return ids.join(",");
};

/** The selected ids that still name a group, in the groups' order: ids of deleted groups drop out. */
export const keepExistingGroups = (
  selected: string[],
  groups: { id: string }[],
): string[] => {
  const wanted = new Set(selected);

  return groups.filter((group) => wanted.has(group.id)).map((g) => g.id);
};
