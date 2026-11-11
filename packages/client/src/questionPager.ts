// The questions pager's position: the URL counts questions from 1, the slides
// from 0.

/** The 0-based slide a route's 1-based `:index` names, clamped into the pager; a missing or non-numeric index is the first slide. */
export const slideIndexFromParam = (
  param: string | undefined,
  total: number,
): number => {
  const parsed = Number.parseInt(param ?? "", 10);
  const zeroBased = Number.isNaN(parsed) ? 0 : parsed - 1;

  return Math.max(0, Math.min(zeroBased, total - 1));
};

/** The `:index` string for a 0-based slide. */
export const paramFromSlideIndex = (slide: number): string => {
  return String(slide + 1);
};

/** The slide a scroll position has settled on: the nearest one, since scroll-snap can leave a sub-pixel remainder. */
export const slideIndexAt = (
  scrollLeft: number,
  slideWidth: number,
  total: number,
): number => {
  if (slideWidth <= 0) return 0;

  const nearest = Math.round(scrollLeft / slideWidth);
  return Math.max(0, Math.min(nearest, total - 1));
};
