import { api, ApiError } from "./api";
import { limits } from "./schema";

export const acceptedFiles = ".pdf,.docx,.txt,.md,image/jpeg,image/png,image/webp";
const MAX_FILE = 12 * 1024 * 1024;
const MAX_SCANNED_PAGES = 3;

const tooLittle = "No text was found in that file. Try another file, or paste the text.";

/** Files are opened in the browser. Only their text is sent on, except for pictures and scans. */
export async function readFile(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new ApiError("That file is over 12 MB. Choose a smaller one.");
  const name = file.name.toLowerCase();
  let text: string;
  if (file.type.startsWith("image/")) text = await readPicture(file);
  else if (name.endsWith(".pdf") || file.type === "application/pdf") text = await readPdf(file);
  else if (name.endsWith(".docx")) text = await readDocx(file);
  else if (name.endsWith(".doc")) throw new ApiError("Old .doc files can't be opened. Save it as .docx or PDF first.");
  else if (/\.(txt|md)$/.test(name) || file.type.startsWith("text/")) text = await file.text();
  else throw new ApiError("Use a PDF, Word (.docx), text file or picture.");
  text = text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length < 20) throw new ApiError(tooLittle);
  return text.slice(0, limits.resumeText);
}

async function readPdf(file: File): Promise<string> {
  const { getDocumentProxy, extractText, extractLinks, renderPageAsImage } = await import("unpdf");
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    throw new ApiError(
      e instanceof Error && e.name === "PasswordException"
        ? "That PDF has a password. Save a copy without one and try again."
        : "That PDF couldn't be opened. Try another copy, or paste the text.",
    );
  }
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).join("\n\n");
  if (pages.replace(/\s/g, "").length > 80) {
    // Links hidden behind words such as "Live site" are not part of the visible text.
    const { links } = await extractLinks(pdf).catch(() => ({ links: [] as string[][] }));
    const hidden = [...new Set(links.flat())].filter(
      (l) => /^https?:/i.test(l) && !pages.includes(l.replace(/^https?:\/\/(www\.)?|\/$/g, "")),
    );
    return hidden.length ? `${pages}\n\nLinks in this document:\n${hidden.join("\n")}` : pages;
  }
  const found: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, MAX_SCANNED_PAGES); n++) {
    const image = await renderPageAsImage(pdf, n, { width: 1400, format: "jpeg", quality: 0.8, toDataURL: true });
    found.push((await api.image(image)).text);
  }
  return found.join("\n\n");
}

async function readDocx(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  try {
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value;
  } catch {
    throw new ApiError("That Word file couldn't be opened. Save it again as .docx, or use a PDF.");
  }
}

/** Redrawing the picture makes it smaller and drops hidden details such as the place it was taken. */
export async function readPicture(file: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ApiError("That picture couldn't be opened. Use a JPG, PNG or WebP picture.");
  }
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ApiError("Your browser couldn't open that picture. Paste the text instead.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return (await api.image(canvas.toDataURL("image/jpeg", 0.85))).text;
}
