// Guards someone else's text: no markup on screen, and no link but https.
import { describe, expect, it } from "vitest";

import { descriptionText, type HtmlNode, linkParts } from "./eventDescription";

const node = (
  nodeName: string,
  childNodes: HtmlNode[],
  href?: string,
): HtmlNode => ({
  nodeName,
  childNodes,
  textContent: childNodes.map((child) => child.textContent).join(""),
  getAttribute: () => href ?? null,
});

const text = (value: string): HtmlNode => ({
  nodeName: "#text",
  textContent: value,
  childNodes: [],
});

// Stands in for the browser's parser, which the tests have no copy of.
const parsed = (...nodes: HtmlNode[]) => {
  return () => node("BODY", nodes);
};

describe("descriptionText", () => {
  it("keeps plain text as typed, addresses in brackets too", () => {
    const unused = () => {
      throw new Error("parsed plain text");
    };

    const shown = descriptionText("Ann <a@b.com>\n1 < 2", unused);

    expect(shown).toBe("Ann <a@b.com>\n1 < 2");
  });

  it("drops tags, keeping line breaks and no script", () => {
    const parse = parsed(
      text("Agenda"),
      node("BR", []),
      node("UL", [node("LI", [text("one")]), node("LI", [text("two")])]),
      node("SCRIPT", [text("steal()")]),
      node("P", [node("B", [text("bye")])]),
    );

    const shown = descriptionText("<br>", parse);

    expect(shown).toBe("Agenda\none\ntwo\nbye");
  });

  it("shows a web address its words hide, and no other", () => {
    const parse = parsed(
      node("A", [text("Join")], "https://meet.example/a"),
      text(" "),
      node("A", [text("Tickets")], "http://shop.example/t"),
      text(" "),
      node("A", [text("Run")], "javascript:alert(1)"),
    );

    const shown = descriptionText("<a href=x>", parse);

    expect(shown).toBe(
      "Join (https://meet.example/a) Tickets (http://shop.example/t) Run",
    );
  });
});

describe("linkParts", () => {
  it("finds the link in a place, and none in a street address", () => {
    const hrefs = ["Zoom: https://zoom.example/j/1", "12 Main St"].map(
      (place) => linkParts(place).flatMap((part) => part.href ?? []),
    );

    expect(hrefs).toEqual([["https://zoom.example/j/1"], []]);
  });

  it("links https addresses only, without the sentence's stop", () => {
    const parts = linkParts(
      "See https://a.example/x. Not http://b.example or javascript:x",
    );

    expect(parts).toEqual([
      { text: "See " },
      { text: "https://a.example/x", href: "https://a.example/x" },
      { text: "." },
      { text: " Not " },
      { text: "http://b.example" },
      { text: " or javascript:x" },
    ]);
  });

  it("keeps a closing bracket the address opened", () => {
    const wiki = "https://en.wikipedia.org/wiki/Rose_(plant)";
    const hrefs = [wiki, `(see ${wiki}).`, "[https://a.example/x]"].map(
      (written) => linkParts(written).flatMap((part) => part.href ?? []),
    );

    expect(hrefs).toEqual([[wiki], [wiki], ["https://a.example/x"]]);
  });

  it("links nothing inside an http address", () => {
    const parts = linkParts("http://t.example/?to=https://a.example");

    expect(parts.filter((part) => part.href !== undefined)).toEqual([]);
  });
});
