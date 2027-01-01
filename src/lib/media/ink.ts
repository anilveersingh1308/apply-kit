import type { Rect } from "./geometry";

type Pixels = { data: Uint8ClampedArray; width: number; height: number };
export type Ink = "black" | "blue" | "original";

/**
 * Turns a phone photo of ink on paper into clean ink on white.
 * Each point is compared with the average brightness around it, so shadows and yellow paper disappear.
 * Changes the pixels in place and returns the box around the ink, or null when there is none.
 */
export function cleanInk({ data, width, height }: Pixels, ink: Ink, strength = 0.5): Rect | null {
  const n = width * height;
  const grey = new Float32Array(n);
  for (let i = 0; i < n; i++) grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];

  const W = width + 1;
  const sums = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += grey[y * width + x];
      sums[(y + 1) * W + x + 1] = sums[y * W + x + 1] + row;
    }
  }
  const reach = Math.max(8, Math.round(Math.max(width, height) / 14));
  const high = 0.8 + strength * 0.16;
  const rows = new Uint32Array(height);
  const cols = new Uint32Array(width);
  const target = ink === "blue" ? [20, 40, 140] : [12, 12, 16];

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - reach);
    const y1 = Math.min(height, y + reach + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - reach);
      const x1 = Math.min(width, x + reach + 1);
      const sum = sums[y1 * W + x1] - sums[y0 * W + x1] - sums[y1 * W + x0] + sums[y0 * W + x0];
      const mean = sum / ((y1 - y0) * (x1 - x0));
      const i = y * width + x;
      const amount = Math.min(1, Math.max(0, (high - grey[i] / Math.max(mean, 1)) / 0.22));
      for (let c = 0; c < 3; c++) {
        const colour = ink === "original" ? data[i * 4 + c] * 0.85 : target[c];
        data[i * 4 + c] = 255 + (colour - 255) * amount;
      }
      data[i * 4 + 3] = 255;
      if (amount > 0.5) {
        rows[y]++;
        cols[x]++;
      }
    }
  }
  // A few stray dots do not count as ink.
  const edges = (counts: Uint32Array, least: number) => {
    let a = 0;
    let b = counts.length - 1;
    while (a < b && counts[a] < least) a++;
    while (b > a && counts[b] < least) b--;
    return [a, b];
  };
  const [top, bottom] = edges(rows, 3);
  const [left, right] = edges(cols, 2);
  if (right - left < 8 || bottom - top < 4) return null;
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}
