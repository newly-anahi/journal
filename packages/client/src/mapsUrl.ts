import { linkParts } from "./eventDescription";

// Https only: a location is free text, and no other scheme may become a link.
const linkIn = (location: string): string | undefined => {
  return linkParts(location).find((part) => part.href !== undefined)?.href;
};

/** The link written in the location, else a Google Maps search for its text. */
export const mapsUrl = (location: string): string => {
  const link = linkIn(location);
  if (link !== undefined) return link;

  const search = new URL("https://www.google.com/maps/search/?api=1");
  search.searchParams.set("query", location.trim());
  return search.href;
};

/** The location without its link, which is too long to read. */
export const locationLabel = (location: string): string => {
  const link = linkIn(location);
  const rest = link === undefined ? location : location.replace(link, "");
  return rest.trim() || "Open link";
};
