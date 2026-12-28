// Which pages stand: the one shown, and those a swipe can bring. Each has its
// place in a row, `at`, one screen wide each.

export type Side = "previous" | "next";

/** A page to stand: its name among pages, its address, its name in words. */
export type Standing<A> = { key: string; address: A; name: string | null };

export type Page<A> = Standing<A> & {
  id: number;
  at: number;
  /** The date it was made on: it reads today's once. */
  madeOn: string;
};

export type Strip<A> = {
  /** In the order made: moving one on the screen loses its scroll. */
  pages: Page<A>[];
  /** The place of the page shown. */
  at: number;
  /** How many were ever made. */
  made: number;
};

export type Beside<A> = Record<Side, Standing<A> | null>;

const STEPS: Record<Side, -1 | 1> = { previous: -1, next: 1 };

export const emptyStrip = <A>(): Strip<A> => ({ pages: [], at: 0, made: 0 });

export const shownPage = <A>(strip: Strip<A>): Page<A> | undefined => {
  return strip.pages.find((page) => page.at === strip.at);
};

export const hasBeside = <A>(strip: Strip<A>, side: Side): boolean => {
  return strip.pages.some((page) => page.at === strip.at + STEPS[side]);
};

// A new page at `at`, over whatever stood there or had its name.
const put = <A>(
  strip: Strip<A>,
  standing: Standing<A>,
  at: number,
  today: string,
): Strip<A> => {
  const others = strip.pages.filter(
    (page) => page.at !== at && page.key !== standing.key,
  );
  const id = strip.made + 1;
  const page = { ...standing, id, at, madeOn: today };

  return { pages: [...others, page], at: strip.at, made: id };
};

/**
 * Shows the page `to` names. `step` is the way a swipe went, and every page
 * stays where it is. 0 is a jump: a page not standing replaces them all.
 */
export const turnTo = <A>(
  strip: Strip<A>,
  to: Standing<A>,
  step: -1 | 0 | 1,
  today: string,
): Strip<A> => {
  const found = strip.pages.find((page) => page.key === to.key);
  const at = strip.at + step;
  // The one shown stays itself, whatever day it was made.
  const isReused =
    found !== undefined &&
    (step === 0
      ? found.at === strip.at || found.madeOn === today
      : found.at === at);

  if (isReused) {
    const pages = strip.pages.map((page) =>
      page === found ? { ...page, address: to.address } : page,
    );
    return { ...strip, pages, at: found.at };
  }
  if (step === 0) {
    const none = { pages: [], at: 0, made: strip.made };
    return put(none, to, 0, today);
  }

  return { ...put(strip, to, at, today), at };
};

/** Makes the page on one side, unless it stands already. */
export const standBy = <A>(
  strip: Strip<A>,
  side: Side,
  standing: Standing<A>,
  today: string,
): Strip<A> => {
  const at = strip.at + STEPS[side];
  const stands = strip.pages.some(
    (page) => page.at === at && page.key === standing.key,
  );

  return stands ? strip : put(strip, standing, at, today);
};

/** Only the page shown, like under a dialog left open. */
export const alone = <A>(strip: Strip<A>): Strip<A> => {
  return { ...strip, pages: strip.pages.filter((p) => p.at === strip.at) };
};

/**
 * Once still: the page shown and those beside it, each at its side's address.
 * Drops those further off, and those made on another date. The same strip
 * comes back when nothing changes.
 */
export const settle = <A extends { fullPath: string }>(
  strip: Strip<A>,
  beside: Beside<A>,
  today: string,
): Strip<A> => {
  const pages = strip.pages.flatMap((page) => {
    const far = page.at - strip.at;
    if (far === 0) return [page];
    if (Math.abs(far) > 1 || page.madeOn !== today) return [];

    const side = beside[far < 0 ? "previous" : "next"];
    if (side === null || side.key !== page.key) return [];
    if (side.address.fullPath === page.address.fullPath) return [page];

    return [{ ...page, address: side.address }];
  });

  const isSame =
    pages.length === strip.pages.length &&
    pages.every((page, i) => page === strip.pages[i]);

  return isSame ? strip : { ...strip, pages };
};
