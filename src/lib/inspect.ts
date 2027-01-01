import { showSize } from "./media/bytes";
import { isHeic, isImage, isPdf, isWord } from "./media/image";
import type { ToolId } from "./tools";

export type Advice = { to: ToolId | "apply" | "forms"; why: string };
export type Finding = { facts: string[]; advice: Advice[] };

/** Looks at a file on the device and says what it is good for, most likely first. */
export async function inspect(file: File): Promise<Finding> {
  if (isPdf(file)) return inspectPdf(file);
  if (isWord(file))
    return {
      facts: ["Word file", showSize(file.size)],
      advice: [
        { to: "convert", why: "Turn it into a PDF, which looks the same everywhere." },
        { to: "apply", why: "If this is your resume, make a version for one job." },
      ],
    };
  if (isImage(file)) return inspectPicture(file);
  return { facts: [], advice: [] };
}

async function inspectPdf(file: File): Promise<Finding> {
  const { LockedError, openPdf, pdfText } = await import("./media/pdf");
  try {
    const pdf = await openPdf(file);
    const text = (await pdfText(pdf.bytes)).join("\n");
    const facts = ["PDF", `${pdf.pages} ${pdf.pages === 1 ? "page" : "pages"}`, showSize(file.size)];
    const advice: Advice[] = [];
    const resume =
      /\b(resume|curriculum vitae|work experience|education)\b/i.test(text) && /@/.test(text) && pdf.pages <= 5;
    if (resume)
      advice.push({
        to: "apply",
        why: "This looks like a resume. Make a version for one job, with the email to go with it.",
      });
    if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text))
      advice.push({ to: "hide-details", why: "It shows a 12-digit number. Hide it before you share this." });
    if (file.size > 300_000)
      advice.push({ to: "compress-pdf", why: `It is ${showSize(file.size)}. Many forms allow only 200 to 500 KB.` });
    if (pdf.pages > 1)
      advice.push({ to: "organise-pdf", why: "Keep only the pages a form needs, or change their order." });
    advice.push(
      { to: "sign-pdf", why: "Self-attest it: your signature, the date and the words." },
      { to: "merge-pdf", why: "Join it with other certificates in one PDF." },
      { to: "convert", why: "Turn the pages into pictures, or the text into Word." },
    );
    return { facts, advice: advice.slice(0, 5) };
  } catch (e) {
    if (e instanceof LockedError)
      return {
        facts: ["PDF with a password", showSize(file.size)],
        advice: [{ to: "pdf-password", why: "Forms refuse locked files. Save a copy without the password." }],
      };
    throw e;
  }
}

async function inspectPicture(file: File): Promise<Finding> {
  const { openPicture, scaled } = await import("./media/image");
  const canvas = await openPicture(file);
  const facts = [
    isHeic(file) ? "iPhone photo (HEIC)" : "Picture",
    `${canvas.width} × ${canvas.height} px`,
    showSize(file.size),
  ];
  const small = scaled(canvas, Math.min(1, 300 / Math.max(canvas.width, canvas.height)));
  const { data } = small.getContext("2d")!.getImageData(0, 0, small.width, small.height);
  let dark = 0;
  let colour = 0;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += data[i] + data[i + 1] + data[i + 2];
  const mean = total / (data.length / 4) / 3;
  for (let i = 0; i < data.length; i += 4) {
    const light = (data[i] + data[i + 1] + data[i + 2]) / 3;
    if (light < mean * 0.6) dark++;
    if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) colour++;
  }
  const n = data.length / 4;
  // A signature is a little dark ink on much pale paper.
  const signature = dark / n > 0.002 && dark / n < 0.13 && colour / n < 0.12 && mean > 120;

  let faces = 0;
  if (!signature)
    try {
      faces = (await (await import("./media/person")).findFaces(canvas)).length;
    } catch {}

  const heavy: Advice[] =
    file.size > 100_000
      ? [{ to: "image-size-kb", why: `It is ${showSize(file.size)}. Bring it under 50 or 100 KB.` }]
      : [];
  const heic: Advice[] = isHeic(file)
    ? [{ to: "convert", why: "Most websites can't open HEIC. Turn it into JPG." }]
    : [];
  if (signature)
    return {
      facts: [...facts, "looks like writing on paper"],
      advice: [
        { to: "signature", why: "Clean the paper and set the exact size for a form." },
        { to: "images-to-pdf", why: "If this is a document, save it as a PDF." },
        { to: "sign-pdf", why: "Self-attest it: your signature, the date and the words." },
        { to: "picture-to-text", why: "Copy the words out of it." },
      ],
    };
  if (faces)
    return {
      facts: [...facts, faces === 1 ? "one face found" : `${faces} faces found`],
      advice: [
        ...heic,
        { to: "passport-photo", why: "Make a passport or form photo. Your face is placed for you." },
        { to: "white-background", why: "Give it a plain white background." },
        { to: "photo-sheet", why: "Print many copies on one sheet." },
        ...heavy,
      ],
    };
  return {
    facts,
    advice: [
      ...heic,
      ...heavy,
      { to: "images-to-pdf", why: "Save it as a PDF, alone or with others." },
      { to: "resize-image", why: "Set exact pixels, cm and KB." },
      { to: "hide-details", why: "If it is an ID card, hide the number before you share it." },
    ],
  };
}
