import type { FileSpec } from "../forms/forms";
import { specPixels } from "../forms/forms";
import { growTo, headCrop, keepInside, largest, type Rect } from "./geometry";
import { asFile, cut, encode, FileError, isImage, isPdf, openPicture, scaled, whole, type Made } from "./image";
import { cleanInk, type Ink } from "./ink";

export type Kind = FileSpec["kind"];
export const isInk = (kind: Kind | undefined) => kind === "signature" || kind === "thumb" || kind === "declaration";

/** Cleans a signature, thumb print or note. Returns the new picture and the box around the ink. */
export function inkPicture(source: HTMLCanvasElement, ink: Ink, strength: number) {
  // 1600 pixels are plenty for a signature and keep this quick on phones.
  const canvas = cut(source, whole(source), scaledSize(source, 1600), "#ffffff");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new FileError("This browser couldn't open the picture.");
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const box = cleanInk(pixels, ink, strength);
  ctx.putImageData(pixels, 0, 0);
  return { canvas, box };
}
const scaledSize = (c: HTMLCanvasElement, longest: number) => {
  const by = Math.min(1, longest / Math.max(c.width, c.height));
  return { width: c.width * by, height: c.height * by };
};

/** Makes white see-through, for a signature that is placed on a document. */
export function clearWhite(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = cut(source, whole(source), source, null);
  const ctx = canvas.getContext("2d");
  if (!ctx) return source;
  const p = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < p.data.length; i += 4) {
    const light = Math.min(p.data[i], p.data[i + 1], p.data[i + 2]);
    p.data[i + 3] = Math.min(p.data[i + 3], (255 - light) * 1.15);
  }
  ctx.putImageData(p, 0, 0);
  return canvas;
}

/** The best first guess for a crop: around the face, around the ink, or the middle. */
export async function firstCrop(
  canvas: HTMLCanvasElement,
  kind: Kind | undefined,
  ratio: number | null,
  box: Rect | null,
  head = 0.7,
): Promise<{ rect: Rect; faces: number | null }> {
  if (box) return { rect: ratio ? growTo(box, ratio, 0.06) : growTo(box, box.w / box.h, 0.06), faces: null };
  if (kind === "photo" && ratio) {
    try {
      const faces = await (await import("./person")).findFaces(canvas);
      if (faces.length) return { rect: keepInside(headCrop(faces[0], ratio, head), canvas), faces: faces.length };
      return { rect: largest(canvas, ratio), faces: 0 };
    } catch {
      // The face finder is a help, not a need. Without it the person places the box.
    }
  }
  return { rect: largest(canvas, ratio), faces: null };
}

export type Fitted = { file: File; made: Made | null; note: string };

/** Makes one form file with no questions asked. The person can adjust it afterwards. */
export async function autoFit(files: File[], spec: FileSpec, onStep?: (t: string) => void): Promise<Fitted> {
  if (!files.length) throw new FileError("Add a file first.");
  if (spec.kind === "pdf") return fitPdf(files, spec, onStep);
  const file = files[0];
  if (!isImage(file)) throw new FileError("This needs a photo or a scan saved as a picture.");
  let canvas = await openPicture(file);
  let box: Rect | null = null;
  if (isInk(spec.kind)) {
    const clean = inkPicture(
      canvas,
      spec.kind === "signature" || spec.kind === "declaration" ? "black" : "original",
      0.5,
    );
    if (!clean.box)
      throw new FileError("No ink was found. Take the photo closer, in good light, on plain white paper.");
    ({ canvas, box } = clean);
  }
  const size = specPixels(spec);
  const ratio = size ? size[0] / size[1] : null;
  const { rect, faces } = await firstCrop(canvas, spec.kind, ratio, box, spec.head);
  const out = size ? { width: size[0], height: size[1] } : scaledSize(canvas, 1800);
  const cropped = cut(canvas, rect, size ? out : { width: rect.w, height: rect.h }, "#ffffff");
  const made = await encode(size ? cropped : scaled(cropped, Math.min(1, 1800 / Math.max(rect.w, rect.h))), {
    format: "jpg",
    minKB: spec.minKB,
    maxKB: spec.maxKB,
    dpi: spec.dpi ?? 200,
    fixedSize: Boolean(size),
  });
  const notes = [
    faces === 0 ? "No face was found. Check the crop." : "",
    faces && faces > 1 ? "More than one face was found. Check the crop." : "",
    size && rect.w < size[0] * 0.8 ? "The original is small, so this may look soft." : "",
    made.lowQuality ? "The limit is tight, so the quality is low. Check that it is clear." : "",
  ];
  return { file: asFile(made.blob, `${spec.id}.jpg`), made, note: notes.filter(Boolean).join(" ") };
}

async function fitPdf(files: File[], spec: FileSpec, onStep?: (t: string) => void): Promise<Fitted> {
  const { buildPdf, openPdf, pictureToPdf, squeeze } = await import("./pdf");
  const docs = [];
  for (const f of files) {
    if (isPdf(f)) docs.push(await openPdf(f));
    else if (isImage(f)) docs.push(await pictureToPdf(f, "a4"));
    else throw new FileError("Add PDFs or pictures.");
  }
  const pages = docs.flatMap((d, doc) => Array.from({ length: d.pages }, (_, page) => ({ doc, page, turn: 0 })));
  const bytes = docs.length === 1 ? docs[0].bytes : await buildPdf(docs, pages);
  const done = await squeeze(bytes, spec.maxKB ?? 20_000, onStep);
  if (!done.reached)
    throw new FileError(
      `This can't go under ${spec.maxKB} KB and stay readable. Remove pages, or scan it again in black and white.`,
    );
  let blob = done.blob;
  let note =
    done.how === "flattened" ? "The pages were redrawn to fit. Zoom in and check that every word is clear." : "";
  if (spec.minKB && blob.size < spec.minKB * 1024) {
    // Readers ignore anything after the end mark, so this only adds weight.
    const missing = spec.minKB * 1024 - blob.size;
    blob = new Blob([blob, `\n%${" ".repeat(missing)}\n%%EOF\n`], { type: "application/pdf" });
    note ||= "The file was below the smallest size, so harmless empty space was added.";
  }
  return { file: asFile(blob, `${spec.id}.pdf`), made: null, note };
}
