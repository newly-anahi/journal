// The eight icons, each a list of layers for trace.mjs. Every flower is the notification icon's.
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { compile } from "./trace.mjs";
const small = readFileSync(
  new URL("../app-icon/notification.svg", import.meta.url),
  "utf8",
);
const flower = [...small.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
const [ballL, ballR, , , core, lip, front] = flower;
const middle = [ballL, ballR, core, lip, front];
// the flower's base lands on x,y
const place = (x, y, k, r = 0) =>
  `translate(${x} ${y}) rotate(${r}) scale(${k}) translate(-500 -780)`;
const all = (ds, t, x = {}) => ds.map((d) => ({ d, t, ...x }));
// laid over what's behind, with a gap round it
const over = (ds, t) => [...all(ds, t, { gap: 42 }), ...all(ds, t)];

// leaves: folded under the open flower, still reaching up on the bud
const downL = "M120 985C190 850 330 790 505 800C470 940 300 1030 120 985Z";
const downR = "M885 965C810 845 680 790 505 800C545 930 700 1015 885 965Z";
const upL = "M105 800C215 735 420 760 503 868C410 965 210 945 105 800Z";
const upR = "M905 775C795 720 590 750 503 868C600 960 800 930 905 775Z";

const closed = place(12, 18, 0.0258),
  grown = place(12, 17.3, 0.0258),
  stemmed = place(13.4, 14.6, 0.0222, 20);
const rose = all(flower, place(11.8, 19.9, 0.0262));
const rosePath = (await compile(rose)).match(/ d="([^"]+)"/)[1];
const shrink = "translate(12 12) scale(.89) translate(-12 -12)";

export const icons = {
  seed: [
    {
      d: "M12.9 5.8C16.2 8.4 17.4 11.2 16.7 14.2C16 17.2 13.6 18.7 11 18.1C8.2 17.4 6.8 14.8 7.5 11.9C8.2 9.2 10.1 7.2 12.9 5.8Z",
    },
    { d: "M11.9 9.6C10.5 10.8 9.9 12.4 10.3 14.2", cut: 1.15 },
  ],
  bud: [...all([upL, upR], closed), ...over(middle, closed)],
  bloom: [...all([downL, downR], grown), ...over(flower, grown)],
  petal: [
    {
      d: "M1.6 6.8C8 5.8 16.4 9 22.6 2.8C23.6 12.4 18.8 20.8 10.8 21.8C5.4 20.4 1.2 14 1.6 6.8Z",
      t: "translate(12 12) rotate(28) scale(.9) translate(-13.1 -12.2)",
    },
  ],
  rose,
  "rose-outline": [
    { d: rosePath, t: shrink, soft: 3 },
    { d: rosePath, t: shrink, tone: 3 },
    { d: rosePath, t: shrink, line: 0.75 },
  ],
  sprig: [
    { d: "M13.6 13.4C11.8 16 10.6 18.6 10.4 23", line: 1.6 },
    { d: "M.8 12.6C6.4 12.6 10.4 15 11 19.6C5.6 20.6 1.6 18 .8 12.6Z" },
    ...over(middle, stemmed),
  ],
  sprout: [
    { d: "M11.6 21C11.2 17.4 11.2 14 12.2 10.6", line: 1.2 },
    { d: "M1.4 6.4C7.4 6.6 11.4 9.4 11.6 14.8C5.8 15.4 1.8 12 1.4 6.4Z" },
    {
      d: "M21.8 1.4C16.2 2.4 11.8 5.6 11.8 11.2C17.8 12 21.8 7.8 21.8 1.4Z",
      gap: 0.7,
    },
    { d: "M4.6 8.8C6.8 9.6 8.6 11 9.8 13", cut: 0.5 },
    { d: "M19.2 4.2C16.8 5.4 14.8 7.2 13.6 9.6", cut: 0.5 },
    {
      d: "M2.6 21.9C5.4 19.4 8.8 18.4 12.2 18.5C15.6 18.6 18.8 19.6 21.4 21.9C15.4 23 8.6 23 2.6 21.9Z",
      gap: 0.7,
    },
  ],
};
