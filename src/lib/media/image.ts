import { leastBytes, mostBytes, padTo, setDpi } from "./bytes";
import type { Rect, Size } from "./geometry";

/** An error whose text can be shown to the person as it is. */
export class FileError extends Error {}

export type ImageFormat = "jpg" | "png" | "webp";
export const mime: Record<ImageFormat, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

const MOST_PIXELS = 30_000_000;

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new FileError("This browser ran out of room for pictures. Close other tabs and try again.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}
export const whole = (c: Size): Rect => ({ x: 0, y: 0, w: c.width, h: c.height });
export const scaled = (c: HTMLCanvasElement, by: number) =>
  by === 1 ? c : cut(c, whole(c), { width: c.width * by, height: c.height * by }, null);

export const isHeic = (f: File) => /\.(heic|heif)$/i.test(f.name) || /hei[cf]/.test(f.type);
export const isImage = (f: File) => f.type.startsWith("image/") || isHeic(f);
export const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
export const isWord = (f: File) => /\.docx$/i.test(f.name);

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (isHeic(file)) {
    const { heicTo } = await import("heic-to/csp");
    try {
      return await heicTo({ blob: file, type: "bitmap" });
    } catch {
      throw new FileError("That iPhone photo couldn't be opened. Save it as JPG on the phone and try again.");
    }
  }
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Some types, such as SVG, open only through an image element.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch {
      throw new FileError("That picture couldn't be opened. Use a JPG, PNG, WebP or HEIC file.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Opens a picture upright and without its hidden details, such as the place it was taken. */
export async function openPicture(file: File): Promise<HTMLCanvasElement> {
  const source = await decode(file);
  const w = ("naturalWidth" in source ? source.naturalWidth : source.width) || 1000;
  const h = ("naturalHeight" in source ? source.naturalHeight : source.height) || 1000;
  const scale = Math.min(1, Math.sqrt(MOST_PIXELS / (w * h)));
  const { canvas, ctx } = makeCanvas(w * scale, h * scale);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ("close" in source) source.close();
  return canvas;
}

/** Turns a picture by any angle. The canvas grows so nothing is cut off. */
export function rotate(source: HTMLCanvasElement, degrees: number, background: string | null): HTMLCanvasElement {
  if (!degrees) return source;
  const a = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.abs(Math.sin(a)), Math.abs(Math.cos(a))];
  const { canvas, ctx } = makeCanvas(
    source.width * cos + source.height * sin,
    source.width * sin + source.height * cos,
  );
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(a);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

/** Cuts out a box and resizes it. Large reductions go in halves, which keeps small photos sharp. */
export function cut(source: HTMLCanvasElement, r: Rect, out: Size, background: string | null): HTMLCanvasElement {
  let from = source;
  let box = r;
  while (box.w > out.width * 2 && box.h > out.height * 2 && box.w > 64) {
    const { canvas, ctx } = makeCanvas(box.w / 2, box.h / 2);
    ctx.drawImage(from, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
    from = canvas;
    box = whole(canvas);
  }
  const { canvas, ctx } = makeCanvas(out.width, out.height);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(from, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => {
    const done = (b: Blob | null) =>
      b ? resolve(b) : reject(new FileError("This browser couldn't save the picture."));
    canvas.toBlob(done, type, quality);
  });

export type Target = {
  format: ImageFormat;
  minKB?: number;
  maxKB?: number;
  dpi?: number;
  /** When false, the picture may be made smaller to reach the size limit. */
  fixedSize: boolean;
};
export type Made = { blob: Blob; width: number; height: number; padded: boolean; lowQuality: boolean };

/** Finds the best quality that fits under a limit. Null when even the lowest allowed quality is too large. */
async function bestQuality(canvas: HTMLCanvasElement, type: string, most: number, lowest: number) {
  let low = lowest;
  let high = 0.95;
  let best: { blob: Blob; quality: number } | null = null;
  for (let i = 0; i < 8; i++) {
    const quality = i === 0 ? high : (low + high) / 2;
    const blob = await toBlob(canvas, type, quality);
    if (blob.size <= most) {
      best = { blob, quality };
      if (i === 0) break;
      low = quality;
    } else high = quality;
  }
  if (best) return best;
  const blob = await toBlob(canvas, type, lowest);
  return blob.size <= most ? { blob, quality: lowest } : null;
}

/** Saves a picture inside a KB range, keeping the best quality that fits. */
export async function encode(source: HTMLCanvasElement, t: Target): Promise<Made> {
  // JPG has no transparency, so clear areas become white instead of black.
  let canvas = t.format === "jpg" ? cut(source, whole(source), source, "#ffffff") : source;
  const type = mime[t.format];
  const most = t.maxKB ? mostBytes(t.maxKB) - 40 : Infinity;
  const least = t.minKB ? leastBytes(t.minKB) : 0;

  for (let round = 0; round < 14; round++) {
    // Below 0.45 a picture looks poor. When its size is free, fewer pixels look better than that.
    const found = await bestQuality(canvas, type, most, t.fixedSize ? 0.03 : 0.45);
    if (found) {
      if (found.blob.type !== type) throw new FileError("This browser can't save that format. Choose JPG or PNG.");
      let bytes = new Uint8Array(await found.blob.arrayBuffer());
      if (t.dpi) bytes = setDpi(bytes, t.dpi);
      const padded = bytes.length < least;
      if (padded) bytes = padTo(bytes, least);
      return {
        blob: new Blob([bytes], { type }),
        width: canvas.width,
        height: canvas.height,
        padded,
        lowQuality: found.quality < 0.3,
      };
    }
    if (t.fixedSize) break;
    canvas = scaled(canvas, 0.8);
  }
  throw new FileError(
    t.format === "png"
      ? "A PNG can't be that small at this size. Choose JPG, or allow a larger file."
      : "The picture can't be that small at this size. Allow a larger file, or use fewer pixels.",
  );
}

export const asFile = (blob: Blob, name: string) => new File([blob], name, { type: blob.type });
export const baseName = (name: string) => name.replace(/\.[^.]+$/, "") || "file";

/** Prints a name and date along the bottom of a photo, as some forms ask. The final size does not change. */
export function addStrip(photo: HTMLCanvasElement, lines: string[]): HTMLCanvasElement {
  const text = lines.map((l) => l.trim()).filter(Boolean);
  if (!text.length) return photo;
  const { canvas, ctx } = makeCanvas(photo.width, photo.height);
  const line = Math.max(11, Math.round(photo.height * 0.075));
  const strip = Math.round(line * (text.length + 0.5));
  ctx.drawImage(photo, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, photo.height - strip, canvas.width, strip);
  ctx.fillStyle = "#111";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  text.forEach((t, i) => {
    let size = line * 0.82;
    const font = () => (ctx.font = `600 ${size}px Arial, "Nirmala UI", sans-serif`);
    font();
    while (ctx.measureText(t).width > canvas.width * 0.96 && size > 6) {
      size -= 1;
      font();
    }
    ctx.fillText(t, canvas.width / 2, photo.height - strip + line * (i + 0.75));
  });
  return canvas;
}
