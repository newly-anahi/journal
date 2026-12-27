import { describe, expect, it } from "vitest";

import { locationLabel, mapsUrl } from "./mapsUrl";

const searchedFor = (location: string): string | null => {
  const url = new URL(mapsUrl(location));
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/");
  expect(url.searchParams.get("api")).toBe("1");
  return url.searchParams.get("query");
};

describe("mapsUrl", () => {
  it("searches for an address as typed, trimmed", () => {
    const address = "Café & Bar #2, Calle Peñón 5";
    expect(searchedFor(`  ${address}\n`)).toBe(address);
  });

  it("returns a bare maps link", () => {
    const link = "https://maps.app.goo.gl/abc";
    expect(mapsUrl(link)).toBe(link);
  });

  it("finds a link joined to a name", () => {
    expect(mapsUrl("Some Placehttps://maps.app.goo.gl/abc")).toBe(
      "https://maps.app.goo.gl/abc",
    );
  });

  it("leaves the brackets around a link out of it", () => {
    const location = "Zoom (https://zoom.example/j/1)";

    expect(mapsUrl(location)).toBe("https://zoom.example/j/1");
  });

  it.each(["javascript:alert(1)", "intent://x", "http://x.com"])(
    "searches for %s instead of linking it",
    (location) => {
      expect(searchedFor(location)).toBe(location);
    },
  );
});

describe("locationLabel", () => {
  it("leaves the link out", () => {
    expect(locationLabel("Some Placehttps://maps.app.goo.gl/abc")).toBe(
      "Some Place",
    );
  });

  it("names a link with nothing around it", () => {
    expect(locationLabel("https://maps.app.goo.gl/abc")).toBe("Open link");
  });

  it("is the text when there is no link", () => {
    expect(locationLabel(" Main Street 1 ")).toBe("Main Street 1");
  });
});
