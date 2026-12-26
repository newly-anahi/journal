// Writes ../sheet.png: the app icon and every icon, big and at its real sizes, light and dark.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { URL } from "node:url";
const sizes = {
  seed: [16, 18],
  bud: [16, 18],
  bloom: [16, 18],
  petal: [6, 8],
  rose: [10, 12, 24],
  "rose-outline": [20, 24],
  sprig: [20],
  sprout: [48, 64],
};
// Each icon's colour in the app, else the muted text's.
const inks = {
  bloom: "special",
  rose: "special",
  "rose-outline": "accent-strong",
};
const inner = (p) =>
  readFileSync(new URL(`../${p}.svg`, import.meta.url), "utf8").replace(
    /^<svg[^>]*>|<\/svg>\s*$/g,
    "",
  );
const scss = readFileSync(
  new URL("_palette.scss", import.meta.resolve("@journal/ui-common/mixins")),
  "utf8",
);
const theme = (k) =>
  Object.fromEntries(
    [
      ...scss
        .split(`$${k}: (`)[1]
        .split(");")[0]
        .matchAll(/"([\w-]+)": (#\w+)/g),
    ].map((m) => [m[1], m[2]]),
  );
const at = (n, size, x, y) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})">${inner(`icons/${n}`)}</g>`;
const panel = (k, x) => {
  const c = theme(k);
  const cells = ["app icon", ...Object.keys(sizes)].map((n, i) => {
    let art;
    if (n === "app icon")
      art = `<svg x="29" y="14" width="72" height="72" viewBox="0 0 1000 1000">${inner("app-icon/icon")}</svg>`;
    else {
      const tall = Math.max(...sizes[n]),
        big = tall < 48;
      let left = 65 - sizes[n].reduce((s, z) => s + z + 8, -8) / 2;
      const row = sizes[n]
        .map((z) => {
          const g = at(n, z, left, big ? 104 - z / 2 : 90 - z);
          left += z + 8;
          return g;
        })
        .join("");
      art = `<g fill="${c[inks[n] ?? "text-muted"]}">${big ? at(n, 60, 35, 14) : ""}${row}</g>`;
    }
    return `<g transform="translate(${(i % 3) * 130} ${Math.floor(i / 3) * 158})">${art}<text x="65" y="138" font-family="Helvetica Neue" font-size="11" fill="${c["text-muted"]}" text-anchor="middle">${n}</text></g>`;
  });
  return `<g transform="translate(${x} 0)"><rect width="390" height="480" fill="${c.bg}" />${cells.join("")}</g>`;
};
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="2340" height="1440" viewBox="0 0 780 480">${panel("light", 0)}${panel("dark", 390)}</svg>`;
writeFileSync(
  new URL("../sheet.png", import.meta.url),
  execFileSync("rsvg-convert", [], { input: sheet, maxBuffer: 1e9 }),
);
