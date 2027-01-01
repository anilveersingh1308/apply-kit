import type { PDFDocument, PDFDict, PDFContext } from "@cantoo/pdf-lib";
import { mostBytes } from "./bytes";
import { encode, FileError, makeCanvas, openPicture, scaled, toBlob } from "./image";

/** PDF work in the browser. pdf-lib changes files; PDF.js, through unpdf, draws pages and reads text. */
type Bytes = Uint8Array<ArrayBuffer>;
export type PageRef = { doc: number; page: number; turn: number };
export type OpenPdf = { name: string; bytes: Bytes; pages: number };
export class LockedError extends FileError {}

const A4: [number, number] = [595.28, 841.89];
const lib = () => import("@cantoo/pdf-lib");
export const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as Bytes], { type: "application/pdf" });
const pack = async (doc: PDFDocument): Promise<Bytes> => new Uint8Array(await doc.save({ useObjectStreams: true }));

/** Opens a PDF. With the right password it returns an unlocked copy. */
export async function openPdf(file: File, password?: string): Promise<OpenPdf> {
  const { PDFDocument } = await lib();
  let bytes: Bytes = new Uint8Array(await file.arrayBuffer());
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, password === undefined ? {} : { password });
  } catch (e) {
    const text = e instanceof Error ? `${e.name} ${e.message}` : "";
    if (/encrypt|password/i.test(text))
      throw new LockedError(
        password === undefined
          ? "This PDF has a password. Remove it first with “Add or remove a PDF password”."
          : "That password didn't open it. Check capital letters and try again.",
      );
    throw new FileError("That PDF couldn't be opened. It may be damaged.");
  }
  if (password !== undefined || doc.isEncrypted) {
    // Copying the pages into a new file leaves the lock behind.
    const free = await PDFDocument.create();
    for (const page of await free.copyPages(doc, doc.getPageIndices())) free.addPage(page);
    bytes = await pack(free);
    doc = free;
  }
  return { name: file.name, bytes, pages: doc.getPageCount() };
}

/** Draws every page in turn, so a long file never fills the memory. */
export async function eachPage(
  bytes: Uint8Array,
  width: number | ((page: number) => number),
  visit: (canvas: HTMLCanvasElement, page: number, total: number) => unknown,
  only?: number[],
) {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes.slice());
  try {
    for (const i of only ?? Array.from({ length: pdf.numPages }, (_, n) => n)) {
      const p = await pdf.getPage(i + 1);
      const target = typeof width === "number" ? width : width(i);
      const view = p.getViewport({ scale: target / p.getViewport({ scale: 1 }).width });
      const { canvas, ctx } = makeCanvas(view.width, view.height);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await p.render({ canvas, canvasContext: ctx, viewport: view }).promise;
      p.cleanup();
      await visit(canvas, i, pdf.numPages);
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Puts a picture on its own page: A4 with a small margin, or a page of the picture's own shape. */
export async function pictureToPdf(file: File, page: "a4" | "same"): Promise<OpenPdf> {
  const { PDFDocument } = await lib();
  const doc = await PDFDocument.create();
  const opened = await openPicture(file);
  const canvas = scaled(opened, Math.min(1, 2400 / Math.max(opened.width, opened.height)));
  const { blob } = await encode(canvas, { format: "jpg", fixedSize: true });
  const image = await doc.embedJpg(await blob.arrayBuffer());
  const wide = image.width > image.height;
  const own: [number, number] = [(image.width * 72) / 200, (image.height * 72) / 200];
  const size = page === "same" ? own : wide ? ([A4[1], A4[0]] as [number, number]) : A4;
  const margin = page === "a4" ? 24 : 0;
  const s = Math.min((size[0] - margin * 2) / image.width, (size[1] - margin * 2) / image.height);
  const [w, h] = [image.width * s, image.height * s];
  doc.addPage(size).drawImage(image, { x: (size[0] - w) / 2, y: (size[1] - h) / 2, width: w, height: h });
  return { name: file.name, bytes: await pack(doc), pages: 1 };
}

/** Builds one PDF from chosen pages of several files, in the given order. */
export async function buildPdf(docs: OpenPdf[], pages: PageRef[], o: { numbers?: boolean } = {}): Promise<Bytes> {
  if (!pages.length) throw new FileError("No pages are left. Add a file or put a page back.");
  const { PDFDocument, degrees, StandardFonts, rgb } = await lib();
  const out = await PDFDocument.create();
  const open = new Map<number, PDFDocument>();
  for (const ref of pages) {
    const source = open.get(ref.doc) ?? (await PDFDocument.load(docs[ref.doc].bytes));
    open.set(ref.doc, source);
    const [page] = await out.copyPages(source, [ref.page]);
    if (ref.turn) page.setRotation(degrees((page.getRotation().angle + ref.turn) % 360));
    out.addPage(page);
  }
  if (o.numbers) {
    const font = await out.embedFont(StandardFonts.Helvetica);
    out.getPages().forEach((p, i, all) => {
      const text = `Page ${i + 1} of ${all.length}`;
      const x = p.getWidth() / 2 - font.widthOfTextAtSize(text, 9) / 2;
      p.drawText(text, { x, y: 14, size: 9, font, color: rgb(0.25, 0.25, 0.25) });
    });
  }
  return pack(out);
}

/** Makes the photos inside a PDF lighter and leaves its text alone. */
async function lighterPictures(bytes: Uint8Array, longest: number, quality: number): Promise<Bytes> {
  const { PDFDocument, PDFName, PDFNumber, PDFRawStream } = await lib();
  const doc = await PDFDocument.load(bytes);
  // Only ordinary colour and grey photos are touched. Masks and print colours could change their look.
  const isPhoto = (dict: PDFDict, context: PDFContext) => {
    const value = (key: string) => String(context.lookup(dict.get(PDFName.of(key))) ?? "");
    return (
      value("Subtype") === "/Image" &&
      value("Filter") === "/DCTDecode" &&
      !dict.has(PDFName.of("Decode")) &&
      /DeviceRGB|DeviceGray|ICCBased|CalRGB/.test(value("ColorSpace"))
    );
  };
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || !isPhoto(object.dict, doc.context)) continue;
    try {
      const raw = object.getContents();
      // Print-colour JPEGs carry an Adobe mark and four channels, which browsers misread.
      if (raw.length < 12_000 || channels(raw) === 4) continue;
      const bitmap = await createImageBitmap(new Blob([raw as Bytes], { type: "image/jpeg" }), {
        imageOrientation: "none",
      });
      const s = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
      const { canvas, ctx } = makeCanvas(bitmap.width * s, bitmap.height * s);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await toBlob(canvas, "image/jpeg", quality);
      if (blob.size >= raw.length) continue;
      const next = object.dict.clone(doc.context);
      next.set(PDFName.of("Width"), PDFNumber.of(canvas.width));
      next.set(PDFName.of("Height"), PDFNumber.of(canvas.height));
      next.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
      next.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
      next.delete(PDFName.of("DecodeParms"));
      doc.context.assign(ref, PDFRawStream.of(next, new Uint8Array(await blob.arrayBuffer())));
    } catch {
      // A picture the browser can't read keeps its original form.
    }
  }
  return pack(doc);
}

/** Number of colour channels in a JPEG, from its frame header. */
function channels(b: Uint8Array): number {
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) return 0;
    const kind = b[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return b[i + 9];
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return 0;
}

/** Redraws every page as a picture. Used last, because text can no longer be selected afterwards. */
async function flatten(
  bytes: Uint8Array,
  dpi: number,
  quality: number,
  change?: (canvas: HTMLCanvasElement, page: number) => void,
): Promise<Bytes> {
  const { PDFDocument } = await lib();
  const source = await PDFDocument.load(bytes);
  const widths = source.getPages().map((p) => (p.getRotation().angle % 180 ? p.getHeight() : p.getWidth()));
  const out = await PDFDocument.create();
  const pixels = (i: number) => Math.min(3000, (widths[i] / 72) * dpi);
  await eachPage(bytes, pixels, async (canvas, i) => {
    change?.(canvas, i);
    const image = await out.embedJpg(await (await toBlob(canvas, "image/jpeg", quality)).arrayBuffer());
    const height = (widths[i] * canvas.height) / canvas.width;
    out.addPage([widths[i], height]).drawImage(image, { x: 0, y: 0, width: widths[i], height });
  });
  return pack(out);
}

export type Squeezed = { blob: Blob; how: "already" | "tidied" | "pictures" | "flattened"; reached: boolean };

/** Brings a PDF under a limit in the gentlest way that works. */
export async function squeeze(bytes: Uint8Array, maxKB: number, onStep?: (t: string) => void): Promise<Squeezed> {
  const most = mostBytes(maxKB);
  if (bytes.length <= most) return { blob: pdfBlob(bytes), how: "already", reached: true };
  let best = bytes;
  let how: Squeezed["how"] = "already";
  const offer = (next: Bytes, name: Squeezed["how"]) => {
    if (next.length < best.length) [best, how] = [next, name];
    return best.length <= most;
  };
  const done = (reached: boolean): Squeezed => ({ blob: pdfBlob(best), how, reached });

  onStep?.("Tidying the file…");
  const { PDFDocument } = await lib();
  if (offer(await pack(await PDFDocument.load(bytes)), "tidied")) return done(true);
  onStep?.("Making the pictures lighter…");
  for (const [longest, quality] of [
    [2000, 0.75],
    [1500, 0.62],
    [1150, 0.5],
  ])
    if (offer(await lighterPictures(bytes, longest, quality), "pictures")) return done(true);
  onStep?.("Redrawing the pages…");
  for (const [dpi, quality] of [
    [150, 0.6],
    [120, 0.5],
    [100, 0.42],
    [84, 0.35],
    [72, 0.28],
  ])
    if (offer(await flatten(bytes, dpi, quality), "flattened")) return done(true);
  return done(false);
}

export async function protect(bytes: Uint8Array, password: string): Promise<Blob> {
  const { PDFDocument } = await lib();
  const doc = await PDFDocument.load(bytes);
  doc.encrypt({ userPassword: password, ownerPassword: password, permissions: { printing: "highResolution" } });
  return pdfBlob(await doc.save());
}

export type Mark = { id: string; page: number; x: number; y: number; w: number; h: number } & (
  { kind: "image"; image: HTMLCanvasElement } | { kind: "text"; text: string } | { kind: "hide" }
);

/** Draws one mark. Its position is a share of the page, measured from the top left. */
export function paintMark(ctx: CanvasRenderingContext2D, m: Mark, width: number, height: number) {
  const [x, y, w, h] = [m.x * width, m.y * height, m.w * width, m.h * height];
  if (m.kind === "hide") {
    ctx.fillStyle = "#000";
    ctx.fillRect(x, y, w, h);
  } else if (m.kind === "image") {
    const s = Math.min(w / m.image.width, h / m.image.height);
    const [iw, ih] = [m.image.width * s, m.image.height * s];
    ctx.drawImage(m.image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  } else {
    const lines = m.text.split("\n");
    const row = h / lines.length;
    ctx.fillStyle = "#14213a";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    let size = row * 0.78;
    const font = () => (ctx.font = `600 ${size}px Arial, "Nirmala UI", sans-serif`);
    font();
    while (Math.max(...lines.map((l) => ctx.measureText(l).width)) > w && size > 4) {
      size *= 0.94;
      font();
    }
    lines.forEach((l, i) => ctx.fillText(l, x, y + row * (i + 0.5)));
  }
}

/**
 * Adds signatures and notes, or blacks things out.
 * Hidden parts are removed for good: every page is redrawn, so nothing is left underneath.
 */
export async function markPdf(bytes: Uint8Array, marks: Mark[]): Promise<Blob> {
  const { PDFDocument } = await lib();
  const doc = await PDFDocument.load(bytes);
  const turned = marks.some((m) => doc.getPage(m.page).getRotation().angle % 360);
  if (turned || marks.some((m) => m.kind === "hide")) {
    const paint = (c: HTMLCanvasElement, page: number) => {
      const ctx = c.getContext("2d");
      if (ctx) for (const m of marks) if (m.page === page) paintMark(ctx, m, c.width, c.height);
    };
    return pdfBlob(await flatten(bytes, 170, 0.8, paint));
  }
  for (const m of marks) {
    const page = doc.getPage(m.page);
    const box = page.getCropBox();
    const [w, h] = [m.w * box.width, m.h * box.height];
    // Marks are small transparent pictures, so every script and every hand looks right.
    const { canvas, ctx } = makeCanvas(w * 4, h * 4);
    paintMark(ctx, { ...m, x: 0, y: 0, w: 1, h: 1 }, canvas.width, canvas.height);
    const image = await doc.embedPng(await (await toBlob(canvas, "image/png")).arrayBuffer());
    page.drawImage(image, { x: box.x + m.x * box.width, y: box.y + (1 - m.y - m.h) * box.height, width: w, height: h });
  }
  return pdfBlob(await pack(doc));
}

export async function pdfText(bytes: Uint8Array): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes.slice());
  const { text } = await extractText(pdf, { mergePages: false });
  await pdf.loadingTask.destroy();
  return Array.isArray(text) ? text : [text];
}

/** A plain Word file: paragraphs only, each page starting on a new one. */
export async function textToDocx(pages: string[]): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun } = await import("docx");
  const paragraph = (text: string) =>
    new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text, font: "Calibri", size: 22 })] });
  return Packer.toBlob(new Document({ sections: pages.map((p) => ({ children: p.split("\n").map(paragraph) })) }));
}
