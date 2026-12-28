// Guards the calendar's dragged box: its times become a new thing's, so a wrong
// step, end or day saves the wrong time.
import { describe, expect, it } from "vitest";

import {
  boxAt,
  dateUnder,
  draggedBox,
  scrollToShow,
  tappedStart,
  type TimeBox,
} from "./timeBox";

const HOUR = 64;
const box = (start: number, end: number): TimeBox => {
  return { date: "2026-12-30", start, end };
};

describe("tappedStart", () => {
  it("gives the half hour at or before the tap, inside the day", () => {
    const offsets = [-1, 0, 31, 32, 63, 832, 1535, 1536];

    expect(offsets.map((offset) => tappedStart(offset, 1536))).toEqual([
      0, 0, 0, 30, 30, 780, 1410, 1410,
    ]);
  });
});

describe("boxAt", () => {
  it("is an hour long, moved earlier at the day's end", () => {
    expect(boxAt("2026-12-30", 780)).toEqual(box(780, 840));
    expect(boxAt("2026-12-30", 1410)).toEqual(box(1380, 1440));
  });

  it("keeps a length it's given", () => {
    expect(boxAt("2026-12-30", 1380, 135)).toEqual(box(1305, 1440));
  });
});

describe("draggedBox", () => {
  it("moves in quarter hours, stopping at both midnights", () => {
    const moved = [7, 9, 16, -2000, 2000].map((down) =>
      draggedBox(box(780, 840), "move", down, HOUR),
    );

    expect(moved).toEqual([
      box(780, 840),
      box(795, 855),
      box(795, 855),
      box(0, 60),
      box(1380, 1440),
    ]);
  });

  it("sizes from its top, 15 minutes at the least", () => {
    const sized = [-64, 48, 200, -2000].map((down) =>
      draggedBox(box(780, 840), "start", down, HOUR),
    );

    expect(sized).toEqual([
      box(720, 840),
      box(825, 840),
      box(825, 840),
      box(0, 840),
    ]);
  });

  it("sizes from its bottom, up to the next midnight", () => {
    const sized = [80, -200, 2000].map((down) =>
      draggedBox(box(780, 840), "end", down, HOUR),
    );

    expect(sized).toEqual([box(780, 915), box(780, 795), box(780, 1440)]);
  });

  it("never grows to a whole day", () => {
    expect(draggedBox(box(0, 60), "end", 2000, HOUR)).toEqual(box(0, 1425));
    expect(draggedBox(box(1380, 1440), "start", -2000, HOUR)).toEqual(
      box(15, 1440),
    );
  });

  it("takes a finger's way by the zoom", () => {
    expect(draggedBox(box(780, 840), "move", 32, 32)).toEqual(box(840, 900));
    expect(draggedBox(box(780, 840), "move", 32, 128)).toEqual(box(795, 855));
  });
});

describe("dateUnder", () => {
  // The clocks go forward on the 8th.
  const dates = ["2026-03-06", "2026-03-07", "2026-03-08", "2026-03-09"];
  const under = (offset: number, at: number, today = "2026-03-06") =>
    dateUnder({ offset, width: 100, at, shown: 3, dates, today });

  it("gives a day on the screen, the day the clocks change too", () => {
    expect([-20, 0, 99, 150, 900].map((offset) => under(offset, 0))).toEqual([
      "2026-03-06",
      "2026-03-06",
      "2026-03-06",
      "2026-03-07",
      "2026-03-08",
    ]);
    expect(under(150, 0.9999)).toBe("2026-03-08");
  });

  it("never gives a day gone", () => {
    expect(under(0, 0, "2026-03-07")).toBe("2026-03-07");
  });
});

describe("scrollToShow", () => {
  const shown = (top: number, bottom: number) =>
    scrollToShow({ scrollTop: 500, height: 400, head: 45, top, bottom });

  it("stays for what shows, else scrolls just enough", () => {
    expect(shown(600, 664)).toBe(500);
    expect(shown(850, 914)).toBe(558);
    expect(shown(400, 464)).toBe(355);
  });

  it("keeps the top of what's too tall", () => {
    expect(shown(700, 1400)).toBe(655);
  });
});
