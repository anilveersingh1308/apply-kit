import { looks, type Look } from "./look";

/** `k` scales the letters and `g` scales the space between them. 1 and 1 is the normal look. */
export type Fit = { k: number; g: number };
export const normal: Fit = { k: 1, g: 1 };

export const paperSize = { A4: { width: 595.28, height: 841.89 }, LETTER: { width: 612, height: 792 } } as const;
export const SIDE = 44;
export const PHOTO = { width: 63, height: 81 };

const MOST_SPACE = 1.7;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Every size and gap on the resume, in points. The preview, the PDF and the Word file all read these. */
export function metrics(style: Look["style"], { k, g }: Fit) {
  const s = looks[style];
  const v = k * g;
  return {
    body: round(s.body * k),
    name: round(s.name * k),
    headline: round(12.5 * k),
    heading: round(s.heading * k),
    // Every value that depends on `g` is a straight line, so two measurements are enough to fill a page.
    line: round(1.28 + 0.1 * (g - 1)),
    pad: round(34 + 12 * (g - 1)),
    headTop: round(9 * v),
    headBottom: round(3.5 * v),
    entry: round(4.5 * v),
    row: round(1.6 * v),
    bullet: round(1.4 * v),
  };
}
export type Metrics = ReturnType<typeof metrics>;

/** From roomy to tight. Letters only grow when there is space to match, and gaps close before letters shrink. */
const steps: Fit[] = [
  { k: 1.15, g: 1.25 },
  { k: 1.12, g: 1.2 },
  { k: 1.09, g: 1.15 },
  { k: 1.06, g: 1.1 },
  { k: 1.03, g: 1.05 },
  { k: 1, g: 1 },
  { k: 1, g: 0.85 },
  { k: 0.97, g: 0.8 },
  { k: 0.94, g: 0.75 },
  { k: 0.91, g: 0.75 },
  { k: 0.88, g: 0.7 },
  { k: 0.86, g: 0.7 },
];

export type Fitted = { fit: Fit; pages: number; full: boolean };

/**
 * Finds the letters and gaps that fill whole pages: one page when the text can fit on one, otherwise as few as
 * possible. `measure` gives the height of everything on one endless page, with its margins.
 */
export async function fitPages(
  measure: (f: Fit) => number | Promise<number>,
  style: Look["style"],
  paper: Look["paper"],
): Promise<Fitted> {
  const height = paperSize[paper].height;
  const pad = (g: number) => metrics(style, { k: 1, g }).pad;
  const inner = async (f: Fit) => (await measure(f)) - 2 * pad(f.g);
  const room = (g: number, pages: number) => pages * (height - 2 * pad(g)) - 1;

  const tight = steps[steps.length - 1];
  const least = await inner(tight);
  const pages = Math.max(1, Math.ceil(least / room(tight.g, 1)));

  let low = 0;
  let high = steps.length - 1;
  let used = least;
  while (low < high) {
    const mid = (low + high) >> 1;
    const h = await inner(steps[mid]);
    if (h <= room(steps[mid].g, pages)) {
      high = mid;
      used = h;
    } else low = mid + 1;
  }
  const { k, g } = steps[low];
  const grown = await inner({ k, g: g + 1 });
  const free = room(g, pages) - used;
  const perUnit = grown - used + room(g, pages) - room(g + 1, pages);
  const wanted = g + Math.max(0, free) / Math.max(perUnit, 0.001);
  return {
    fit: { k, g: Math.floor(Math.min(wanted, MOST_SPACE) * 1000) / 1000 },
    pages,
    full: wanted <= MOST_SPACE,
  };
}

/** One step tighter, for when page breaks need more room than the plain height suggests. */
export const tighter = ({ k, g }: Fit): Fit =>
  g > 0.8 ? { k, g: round(Math.max(0.7, g - 0.08)) } : { k: round(Math.max(0.8, k - 0.02)), g };
