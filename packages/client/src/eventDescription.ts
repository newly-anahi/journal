// An event's description, written by someone else: shown as plain text only.

/** As much of a DOM node as its text takes. */
export type HtmlNode = {
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<HtmlNode>;
  getAttribute?: (name: string) => string | null;
};

/** A run of text, a link when `href` is set. */
export type TextPart = { text: string; href?: string };

// Tags a calendar writes. "<name@host>" in plain text is none.
const TAG_PATTERN =
  /<\/?(?:a|b|i|u|p|br|div|span|ul|ol|li|h[1-6]|strong|em|table|tr|td|html|body|html-blob)(?:\s[^<>]*)?\/?>/i;
// Kept in the split, so every other piece is a match.
// `http` too: an `https` address inside one is no link of its own.
const ADDRESS_PATTERN = /(https?:\/\/[^\s<>"]+)/;
const TRAILING_PUNCTUATION = ".,;:!?)]";
const OWN_LINE = new Set([
  ...["P", "DIV", "UL", "OL", "LI", "TABLE", "TR"],
  ...["H1", "H2", "H3", "H4", "H5", "H6"],
]);
const UNSEEN = new Set(["SCRIPT", "STYLE", "#comment"]);

const isHttps = (href: string): boolean => {
  return href.startsWith("https://") && URL.canParse(href);
};

const isAddress = (href: string): boolean => {
  return /^https?:\/\//.test(href) && URL.canParse(href);
};

const countOf = (text: string, character: string): number => {
  return text.split(character).length - 1;
};

// Without the sentence's punctuation. A bracket the address opens stays closed.
const trimAddress = (address: string): string => {
  // Closing brackets with no opening one.
  const spare: Record<string, number> = {
    ")": countOf(address, ")") - countOf(address, "("),
    "]": countOf(address, "]") - countOf(address, "["),
  };

  let end = address.length;
  for (; end > 0; end -= 1) {
    const last = address[end - 1]!;
    if (!TRAILING_PUNCTUATION.includes(last)) break;

    const unmatched = spare[last];
    if (unmatched === undefined) continue;
    if (unmatched <= 0) break;
    spare[last] = unmatched - 1;
  }

  return address.slice(0, end);
};

const onNewLine = (text: string): string => {
  return text === "" || text.endsWith("\n") ? text : `${text}\n`;
};

const append = (text: string, node: HtmlNode): string => {
  const name = node.nodeName;
  if (UNSEEN.has(name)) return text;
  if (name === "#text") return text + (node.textContent ?? "");
  if (name === "BR") return `${text}\n`;

  const before = OWN_LINE.has(name) ? onNewLine(text) : text;
  let after = Array.from(node.childNodes).reduce(append, before);

  // A link's address is shown when its words don't say it.
  const href = name === "A" ? (node.getAttribute?.("href") ?? "") : "";
  const label = (node.textContent ?? "").trim();
  if (isAddress(href) && href !== label) {
    after += label === "" ? href : ` (${href})`;
  }

  return OWN_LINE.has(name) ? onNewLine(after) : after;
};

/**
 * The description's text, line breaks kept. One with HTML in it is read by
 * `parse`, which must run nothing in it, and loses its tags.
 */
export const descriptionText = (
  description: string,
  parse: (html: string) => HtmlNode,
): string => {
  if (!TAG_PATTERN.test(description)) return description.trim();

  const text = append("", parse(description));

  return text.replace(/\n{3,}/g, "\n\n").trim();
};

/** The text cut up so that each `https` address is a link. */
export const linkParts = (text: string): TextPart[] => {
  const parts = text.split(ADDRESS_PATTERN).flatMap((piece, i): TextPart[] => {
    if (i % 2 === 0) return [{ text: piece }];

    const href = trimAddress(piece);
    if (!isHttps(href)) return [{ text: piece }];

    const rest = piece.slice(href.length);
    return [{ text: href, href }, { text: rest }];
  });

  return parts.filter((part) => part.text !== "");
};
