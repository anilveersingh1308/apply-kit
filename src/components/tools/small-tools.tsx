"use client";

import {
  Archive,
  ArrowDown,
  ArrowUp,
  CircleAlert,
  CircleCheck,
  Copy,
  Download,
  FileType2,
  Lock,
  LockOpen,
  Printer,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { readPicture } from "@/lib/files";
import { showSize } from "@/lib/media/bytes";
import { planSheet } from "@/lib/media/geometry";
import {
  asFile,
  baseName,
  cut,
  encode,
  FileError,
  isImage,
  isPdf,
  isWord,
  makeCanvas,
  openPicture,
  scaled,
  toBlob,
  whole,
  type ImageFormat,
} from "@/lib/media/image";
import { eachPage, openPdf, pdfText, pictureToPdf, protect, textToDocx } from "@/lib/media/pdf";
import { copyText, download } from "@/lib/send";
import { FileDrop } from "../file-drop";
import { ErrorText, Segmented, Spinner, toast, useBusy } from "../ui";
import { NumberField, photoSizes, TextField } from "./image-studio";
import { uniqueNames, zipFiles } from "./zip";

const pictures = "image/*,.heic,.heif";
type Made = (f: File) => void;
type Done = { name: string; before: number; file: File | null; note: string };

function DoneList({ list, onZip }: { list: Done[]; onZip: string }) {
  const good = list.flatMap((d) => (d.file ? [d.file] : []));
  return (
    <div className="grid gap-2" role="status">
      {list.map((d, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2 pl-4">
          {d.file ? (
            <CircleCheck size={19} className="shrink-0 text-success" aria-hidden />
          ) : (
            <CircleAlert size={19} className="shrink-0 text-danger" aria-hidden />
          )}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold wrap-anywhere">{d.file?.name ?? d.name}</p>
            <p className={d.file ? "text-muted" : "text-danger"}>
              {d.file ? `${showSize(d.before)} → ${showSize(d.file.size)}${d.note ? `. ${d.note}` : ""}` : d.note}
            </p>
          </div>
          {d.file ? (
            <button
              type="button"
              className="btn shrink-0"
              aria-label={`Download ${d.file.name}`}
              onClick={() => d.file && download(d.file, d.file.name)}
            >
              <Download size={18} aria-hidden />
            </button>
          ) : null}
        </div>
      ))}
      {good.length > 1 ? (
        <button
          type="button"
          className="btn btn-main"
          onClick={async () => {
            const names = uniqueNames(good.map((f) => f.name));
            download(await zipFiles(Object.fromEntries(good.map((f, i) => [names[i], f]))), onZip);
          }}
        >
          <Archive size={18} aria-hidden /> Download all {good.length} as a zip
        </button>
      ) : null}
    </div>
  );
}

function FileList({
  files,
  onRemove,
  onMove,
}: {
  files: File[];
  onRemove: (i: number) => void;
  onMove?: (i: number, by: number) => void;
}) {
  return (
    <ul className="grid gap-2">
      {files.map((f, i) => (
        <li
          key={`${f.name}${i}`}
          className="flex items-center gap-1 rounded-xl border border-line bg-surface py-1 pr-1 pl-4 text-sm"
        >
          <span className="min-w-0 flex-1">
            <b className="wrap-anywhere">{f.name}</b> <span className="text-muted">{showSize(f.size)}</span>
          </span>
          {onMove ? (
            <>
              <button
                type="button"
                className="btn btn-quiet"
                aria-label={`Move ${f.name} up`}
                disabled={!i}
                onClick={() => onMove(i, -1)}
              >
                <ArrowUp size={17} aria-hidden />
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                aria-label={`Move ${f.name} down`}
                disabled={i === files.length - 1}
                onClick={() => onMove(i, 1)}
              >
                <ArrowDown size={17} aria-hidden />
              </button>
            </>
          ) : null}
          <button type="button" className="btn btn-quiet" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)}>
            <X size={17} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
const without = <T,>(list: T[], i: number) => list.filter((_, n) => n !== i);
const moved = <T,>(list: T[], i: number, by: number) => {
  const next = [...list];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  return next;
};
const problem = (e: unknown) => (e instanceof Error && e.message ? e.message : "That file didn't work.");

export function KbTool({ files: first, onMade }: { files: File[]; onMade: Made }) {
  const [files, setFiles] = useState(first);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("50");
  const [side, setSide] = useState("");
  const [done, setDone] = useState<Done[]>([]);
  const [busy, run] = useBusy();
  const go = () =>
    run("go", async () => {
      if (Number(min) && Number(max) && Number(min) >= Number(max))
        throw new FileError("The smallest KB must be lower than the largest KB.");
      const out: Done[] = [];
      for (const f of files) {
        try {
          let c = await openPicture(f);
          if (Number(side)) c = scaled(c, Math.min(1, Number(side) / Math.max(c.width, c.height)));
          const m = await encode(c, {
            format: "jpg",
            minKB: Number(min) || undefined,
            maxKB: Number(max) || undefined,
            fixedSize: Boolean(Number(side)),
          });
          const file = asFile(m.blob, `${baseName(f.name)}-${showSize(m.blob.size).replace(" ", "")}.jpg`);
          out.push({
            name: f.name,
            before: f.size,
            file,
            note: `${m.width} × ${m.height} px${m.padded ? ", empty space added to reach the smallest size" : ""}`,
          });
        } catch (e) {
          out.push({ name: f.name, before: f.size, file: null, note: problem(e) });
        }
        setDone([...out]);
      }
      const last = out.findLast((d) => d.file)?.file;
      if (last) onMade(last);
    });
  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-2">
      <div className="grid min-w-0 content-start gap-4">
        <FileDrop
          compact
          multiple
          title="Add more pictures"
          hint="Any number"
          accept={pictures}
          busy={false}
          busyText=""
          onFiles={(f) => setFiles([...files, ...f])}
        />
        <FileList files={files} onRemove={(i) => setFiles(without(files, i))} />
      </div>
      <div className="grid min-w-0 content-start gap-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            ["10 to 20 KB", "10", "20"],
            ["20 to 50 KB", "20", "50"],
            ["50 to 100 KB", "50", "100"],
            ["Under 200 KB", "", "200"],
          ].map(([name, a, b]) => (
            <button
              key={name}
              type="button"
              aria-pressed={min === a && max === b}
              className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold aria-pressed:border-accent aria-pressed:bg-[#f4f7ff] aria-pressed:text-accent-dark"
              onClick={() => {
                setMin(a);
                setMax(b);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="From KB" value={min} onChange={setMin} />
          <NumberField label="To KB" value={max} onChange={setMax} />
          <NumberField label="Longest side, px" value={side} onChange={setSide} placeholder="same" />
        </div>
        <button type="button" className="btn btn-main min-h-13" disabled={Boolean(busy) || !files.length} onClick={go}>
          {busy ? <Spinner /> : null}{" "}
          {busy ? "Working…" : `Change ${files.length === 1 ? "the picture" : `${files.length} pictures`}`}
        </button>
        <DoneList list={done} onZip="pictures.zip" />
      </div>
    </div>
  );
}

type Out = ImageFormat | "pdf" | "docx" | "txt";
const outs: { id: Out; name: string; from: (f: File) => boolean }[] = [
  { id: "jpg", name: "JPG", from: (f) => isImage(f) || isPdf(f) },
  { id: "png", name: "PNG", from: (f) => isImage(f) || isPdf(f) },
  { id: "webp", name: "WebP", from: isImage },
  { id: "pdf", name: "PDF", from: (f) => isImage(f) || isWord(f) },
  { id: "docx", name: "Word", from: isPdf },
  { id: "txt", name: "Text", from: (f) => isPdf(f) || isWord(f) },
];

export function ConvertTool({ files: first, onMade }: { files: File[]; onMade: Made }) {
  const [files, setFiles] = useState(first);
  const possible = outs.filter((o) => files.length && files.every(o.from));
  const [wanted, setWanted] = useState<Out | null>(null);
  const to = possible.find((o) => o.id === wanted)?.id ?? possible[0]?.id;
  const [done, setDone] = useState<Done[]>([]);
  const [busy, run] = useBusy();
  const wordToPdf = to === "pdf" && files.some(isWord);

  const go = () =>
    run("go", async () => {
      const out: Done[] = [];
      const push = (f: File, blob: Blob, ext: string, note = "", part = "") =>
        out.push({ name: f.name, before: f.size, file: asFile(blob, `${baseName(f.name)}${part}.${ext}`), note });
      for (const f of files) {
        try {
          if (isImage(f) && to === "pdf")
            push(f, new Blob([(await pictureToPdf(f, "a4")).bytes], { type: "application/pdf" }), "pdf");
          else if (isImage(f))
            push(
              f,
              (await encode(await openPicture(f), { format: to as ImageFormat, fixedSize: true })).blob,
              to as string,
            );
          else if (isPdf(f) && (to === "jpg" || to === "png")) {
            const { bytes } = await openPdf(f);
            await eachPage(bytes, 1700, async (canvas, i, total) => {
              push(
                f,
                await toBlob(canvas, to === "jpg" ? "image/jpeg" : "image/png", 0.9),
                to,
                "",
                total > 1 ? `-page-${i + 1}` : "",
              );
              setDone([...out]);
            });
          } else if (isPdf(f)) {
            const pages = await pdfText((await openPdf(f)).bytes);
            if (pages.join("").trim().length < 20)
              throw new FileError("This PDF is a scan without text. Use “Picture to text” on its pages.");
            if (to === "docx") push(f, await textToDocx(pages), "docx", "Text only, without the layout");
            else push(f, new Blob(["\uFEFF", pages.join("\n\n")], { type: "text/plain" }), "txt");
          } else if (isWord(f) && to === "txt") {
            const mammoth = await import("mammoth");
            const { value } = await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
            push(f, new Blob(["\uFEFF", value], { type: "text/plain" }), "txt");
          }
        } catch (e) {
          out.push({ name: f.name, before: f.size, file: null, note: problem(e) });
        }
        setDone([...out]);
      }
      const last = out.findLast((d) => d.file)?.file;
      if (last) onMade(last);
    });

  return (
    <div className="grid min-w-0 gap-5 print:block">
      <div className="grid min-w-0 gap-5 lg:grid-cols-2 print:hidden">
        <div className="grid min-w-0 content-start gap-4">
          <FileDrop
            compact
            multiple
            title="Add more files"
            hint="Pictures, PDF or Word"
            accept={`${pictures},application/pdf,.pdf,.docx`}
            busy={false}
            busyText=""
            onFiles={(f) => setFiles([...files, ...f])}
          />
          <FileList files={files} onRemove={(i) => setFiles(without(files, i))} />
        </div>
        <div className="grid min-w-0 content-start gap-4">
          {to ? (
            <Segmented
              label="Change to"
              value={to}
              options={possible}
              onChange={(v) => {
                setWanted(v);
                setDone([]);
              }}
            />
          ) : (
            <p className="font-medium text-warn">
              {files.length
                ? "These files can't all become the same type. Convert pictures, PDFs and Word files separately."
                : "Add a file to begin."}
            </p>
          )}
          {to === "docx" ? (
            <p className="text-sm text-muted">
              You get the words in a plain Word file. Columns, tables and pictures are not kept.
            </p>
          ) : null}
          {!wordToPdf ? (
            <button type="button" className="btn btn-main min-h-13" disabled={Boolean(busy) || !to} onClick={go}>
              {busy ? <Spinner /> : null} {busy ? "Working…" : "Convert"}
            </button>
          ) : null}
          <DoneList list={done} onZip="converted.zip" />
        </div>
      </div>
      {wordToPdf ? <WordPreview file={files.find(isWord) as File} /> : null}
    </div>
  );
}

/** Shows a Word file as pages. The browser's own print window then makes a PDF with real text in any language. */
function WordPreview({ file }: { file: File }) {
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { renderAsync } = await import("docx-preview");
        if (live && box.current)
          await renderAsync(await file.arrayBuffer(), box.current, undefined, {
            inWrapper: false,
            ignoreLastRenderedPageBreak: false,
          });
        if (live) setReady(true);
      } catch {
        if (live) setError("That Word file couldn't be opened. Save it again as .docx and retry.");
      }
    })();
    return () => void (live = false);
  }, [file]);
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <button type="button" className="btn btn-main" disabled={!ready} onClick={() => window.print()}>
          {ready ? <Printer size={18} aria-hidden /> : <Spinner />} Save as PDF
        </button>
        <p className="text-sm text-muted">
          In the window that opens, choose “Save as PDF”. Check the pages below first.
        </p>
      </div>
      <ErrorText>{error}</ErrorText>
      <div
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="Preview of the Word file"
        className="word-pages relative max-h-[70vh] overflow-auto rounded-xl border border-line bg-white print:max-h-none print:overflow-visible print:border-0"
      />
    </div>
  );
}

const papers: Record<string, { name: string; mm: [number, number] }> = {
  "4x6": { name: "4 × 6 inch", mm: [152.4, 101.6] },
  a4: { name: "A4", mm: [210, 297] },
  "5x7": { name: "5 × 7 inch", mm: [177.8, 127] },
};

export function SheetTool({ file, onMade }: { file: File; onMade: Made }) {
  const [paper, setPaper] = useState("4x6");
  const [w, setW] = useState("3.5");
  const [h, setH] = useState("4.5");
  const [want, setWant] = useState("");
  const [lines, setLines] = useState(true);
  const [sheet, setSheet] = useState<{ canvas: HTMLCanvasElement; url: string; count: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, run] = useBusy();
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const mm: [number, number] = [Number(w) * 10, Number(h) * 10];
        if (!(mm[0] >= 10 && mm[1] >= 10)) throw new FileError("Type the photo's width and height in cm.");
        const photo = await openPicture(file);
        const page = papers[paper].mm;
        const gap = 1.5;
        const plan = planSheet(page, mm, gap);
        if (!plan.count) throw new FileError("The photo is larger than the paper. Choose a smaller size.");
        const dot = 300 / 25.4;
        const count = Math.min(plan.count, Number(want) || plan.count);
        const [cw, ch] = plan.turned ? [mm[1], mm[0]] : mm;
        const { canvas, ctx } = makeCanvas(page[0] * dot, page[1] * dot);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const ratio = mm[0] / mm[1];
        const r =
          photo.width / photo.height > ratio
            ? { w: photo.height * ratio, h: photo.height }
            : { w: photo.width, h: photo.width / ratio };
        const one = cut(
          photo,
          { x: (photo.width - r.w) / 2, y: (photo.height - r.h) / 2, ...r },
          { width: mm[0] * dot, height: mm[1] * dot },
          "#fff",
        );
        const left = (page[0] - (plan.cols * (cw + gap) - gap)) / 2;
        const top = (page[1] - (plan.rows * (ch + gap) - gap)) / 2;
        for (let i = 0; i < count; i++) {
          const x = (left + (i % plan.cols) * (cw + gap)) * dot;
          const y = (top + Math.floor(i / plan.cols) * (ch + gap)) * dot;
          ctx.save();
          ctx.translate(x, y);
          if (plan.turned) {
            ctx.translate(cw * dot, 0);
            ctx.rotate(Math.PI / 2);
          }
          ctx.drawImage(one, 0, 0);
          ctx.restore();
          if (lines) {
            ctx.strokeStyle = "#9aa3b2";
            ctx.lineWidth = 1;
            ctx.strokeRect(x - 1, y - 1, cw * dot + 2, ch * dot + 2);
          }
        }
        const blob = await toBlob(canvas, "image/jpeg", 0.7);
        if (!live) return;
        setSheet({ canvas, url: URL.createObjectURL(blob), count });
        setError("");
      } catch (e) {
        if (live) setError(problem(e));
      }
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [file, paper, w, h, want, lines]);
  useEffect(() => () => void (sheet && URL.revokeObjectURL(sheet.url)), [sheet]);
  const save = (kind: "jpg" | "pdf") =>
    run(kind, async () => {
      if (!sheet) return;
      const { blob } = await encode(sheet.canvas, { format: "jpg", dpi: 300, fixedSize: true });
      const jpg = asFile(blob, `photo-sheet-${paper}.jpg`);
      let made = jpg;
      if (kind === "pdf") {
        const { PDFDocument } = await import("@cantoo/pdf-lib");
        const doc = await PDFDocument.create();
        const size = papers[paper].mm.map((v) => (v / 25.4) * 72) as [number, number];
        doc
          .addPage(size)
          .drawImage(await doc.embedJpg(await blob.arrayBuffer()), { x: 0, y: 0, width: size[0], height: size[1] });
        made = asFile(
          new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
          `photo-sheet-${paper}.pdf`,
        );
      }
      download(made, made.name);
      onMade(jpg);
    });
  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="grid min-h-64 min-w-0 place-items-center rounded-xl bg-[#dfe6f1] p-4">
        {}
        {sheet ? (
          <img src={sheet.url} alt={`A sheet with ${sheet.count} photos`} className="max-h-[66vh] max-w-full shadow" />
        ) : (
          <Spinner />
        )}
      </div>
      <div className="grid content-start gap-4">
        <Segmented
          label="Paper"
          value={paper}
          options={Object.entries(papers).map(([id, p]) => ({ id, name: p.name }))}
          onChange={setPaper}
        />
        <div className="flex flex-wrap gap-1.5">
          {photoSizes.map((s) => (
            <button
              key={s.name}
              type="button"
              className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold hover:border-muted"
              onClick={() => {
                setW(String(s.mm[0] / 10));
                setH(String(s.mm[1] / 10));
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Width, cm" value={w} onChange={setW} />
          <NumberField label="Height, cm" value={h} onChange={setH} />
          <NumberField label="Copies" value={want} onChange={setWant} placeholder="all" />
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={lines}
            onChange={(e) => setLines(e.target.checked)}
          />{" "}
          Cutting lines
        </label>
        <ErrorText>{error}</ErrorText>
        {sheet && !error ? (
          <p className="font-semibold">
            {sheet.count} photos on {papers[paper].name}
          </p>
        ) : null}
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-main flex-1"
            disabled={!sheet || Boolean(error) || Boolean(busy)}
            onClick={() => save("pdf")}
          >
            <Download size={18} aria-hidden /> PDF
          </button>
          <button
            type="button"
            className="btn flex-1"
            disabled={!sheet || Boolean(error) || Boolean(busy)}
            onClick={() => save("jpg")}
          >
            <Download size={18} aria-hidden /> JPG
          </button>
        </div>
        <p className="text-sm text-muted">Print at 100% or “Actual size”. “Fit to page” makes the photos too small.</p>
      </div>
    </div>
  );
}

export function JoinTool({ files: first, onMade }: { files: File[]; onMade: Made }) {
  const [files, setFiles] = useState(first);
  const [way, setWay] = useState<"side" | "down">(first.length === 2 ? "side" : "down");
  const [max, setMax] = useState("");
  const [preview, setPreview] = useState<{ canvas: HTMLCanvasElement; url: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, run] = useBusy();
  useEffect(() => {
    let live = true;
    if (!files.length) return;
    (async () => {
      const all = await Promise.all(files.map(openPicture));
      const side = way === "side";
      // Every picture gets the same height (or width), so the result has straight edges.
      const common = Math.min(1600, Math.max(...all.map((c) => (side ? c.height : c.width))));
      const parts = all.map((c) => ({ c, s: common / (side ? c.height : c.width) }));
      const gap = Math.round(common * 0.03);
      const along = parts.reduce((n, p) => n + (side ? p.c.width : p.c.height) * p.s + gap, gap);
      const { canvas, ctx } = makeCanvas(side ? along : common + gap * 2, side ? common + gap * 2 : along);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      let at = gap;
      for (const { c, s } of parts) {
        const [w, h] = [c.width * s, c.height * s];
        ctx.drawImage(cut(c, whole(c), { width: w, height: h }, "#fff"), side ? at : gap, side ? gap : at, w, h);
        at += (side ? w : h) + gap;
      }
      const url = URL.createObjectURL(await toBlob(canvas, "image/jpeg", 0.7));
      if (live) {
        setPreview({ canvas, url });
        setError("");
      }
    })().catch((e) => live && setError(problem(e)));
    return () => void (live = false);
  }, [files, way]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview.url)), [preview]);
  const save = (kind: "jpg" | "pdf") =>
    run(kind, async () => {
      if (!preview) return;
      const m = await encode(preview.canvas, {
        format: "jpg",
        maxKB: Number(max) || undefined,
        dpi: 200,
        fixedSize: false,
      });
      const jpg = asFile(m.blob, "joined.jpg");
      const made =
        kind === "jpg"
          ? jpg
          : asFile(new Blob([(await pictureToPdf(jpg, "a4")).bytes], { type: "application/pdf" }), "joined.pdf");
      download(made, made.name);
      toast(`Saved, ${showSize(made.size)}.`);
      onMade(made);
    });
  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="grid min-h-64 min-w-0 place-items-center rounded-xl bg-[#dfe6f1] p-4">
        {}
        {preview && files.length ? (
          <img src={preview.url} alt="The joined picture" className="max-h-[66vh] max-w-full shadow" />
        ) : (
          <p className="text-muted">Add pictures to join.</p>
        )}
      </div>
      <div className="grid min-w-0 content-start gap-4">
        <FileDrop
          compact
          multiple
          title="Add another picture"
          hint="For example the back of the card"
          accept={pictures}
          busy={false}
          busyText=""
          onFiles={(f) => setFiles([...files, ...f])}
        />
        <FileList
          files={files}
          onRemove={(i) => setFiles(without(files, i))}
          onMove={(i, by) => setFiles(moved(files, i, by))}
        />
        <Segmented
          label="Place them"
          value={way}
          options={[
            { id: "side", name: "Side by side" },
            { id: "down", name: "One below the other" },
          ]}
          onChange={setWay}
        />
        <NumberField label="Largest JPG size in KB (optional)" value={max} onChange={setMax} />
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-main flex-1"
            disabled={!preview || !files.length || Boolean(busy)}
            onClick={() => save("jpg")}
          >
            <Download size={18} aria-hidden /> JPG
          </button>
          <button
            type="button"
            className="btn flex-1"
            disabled={!preview || !files.length || Boolean(busy)}
            onClick={() => save("pdf")}
          >
            <Download size={18} aria-hidden /> PDF
          </button>
        </div>
      </div>
    </div>
  );
}

export function PasswordTool({ file, onMade }: { file: File; onMade: Made }) {
  const [locked, setLocked] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<File | null>(null);
  const [busy, run] = useBusy();
  useEffect(() => {
    let live = true;
    openPdf(file).then(
      () => live && setLocked(false),
      (e: Error) => {
        if (live) {
          if (/has a password/.test(e.message)) setLocked(true);
          else setError(e.message);
        }
      },
    );
    return () => void (live = false);
  }, [file]);
  const go = () =>
    run("go", async () => {
      setError("");
      try {
        const made = locked
          ? asFile(
              new Blob([(await openPdf(file, password)).bytes], { type: "application/pdf" }),
              `${baseName(file.name)}-open.pdf`,
            )
          : asFile(await protect((await openPdf(file)).bytes, password), `${baseName(file.name)}-locked.pdf`);
        setResult(made);
        // A locked file can't be used by the other functions, so only the open copy is passed on.
        if (locked) onMade(made);
      } catch (e) {
        setError(problem(e));
      }
    });
  if (locked === null)
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <p className="flex items-center gap-2 text-muted">
        <Spinner /> Opening…
      </p>
    );
  return (
    <form
      className="mx-auto grid w-full max-w-md gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <p className="flex items-start gap-3 font-semibold">
        {locked ? (
          <Lock size={20} className="mt-0.5 shrink-0" aria-hidden />
        ) : (
          <LockOpen size={20} className="mt-0.5 shrink-0" aria-hidden />
        )}
        {locked
          ? "This PDF is locked. Type its password to save an open copy."
          : "This PDF is open. Choose a password to lock a copy."}
      </p>
      <label className="block text-sm font-semibold">
        Password
        <input
          className="field mt-1 font-normal"
          type={show ? "text" : "password"}
          autoComplete="off"
          value={password}
          maxLength={100}
          onChange={(e) => {
            setPassword(e.target.value);
            setResult(null);
          }}
        />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={show}
          onChange={(e) => setShow(e.target.checked)}
        />{" "}
        Show the password
      </label>
      {locked ? (
        <p className="text-sm text-muted">
          e-Aadhaar: the first four letters of your name in capitals, then your year of birth. For example, RAVI1998.
        </p>
      ) : (
        <p className="text-sm text-muted">Keep it somewhere safe. Nobody can open the locked copy without it.</p>
      )}
      <ErrorText>{error}</ErrorText>
      <button
        type="submit"
        className="btn btn-main min-h-13"
        disabled={Boolean(busy) || password.length < (locked ? 1 : 4)}
      >
        {busy ? <Spinner /> : null} {locked ? "Remove the password" : "Lock the PDF"}
      </button>
      {result ? (
        <button type="button" className="btn" onClick={() => download(result, result.name)}>
          <Download size={18} aria-hidden /> Download the {locked ? "open" : "locked"} copy ({showSize(result.size)})
        </button>
      ) : null}
    </form>
  );
}

export function TextTool({ file, onMade }: { file: File; onMade: Made }) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState(baseName(file.name));
  const [error, setError] = useState("");
  const [busy, run] = useBusy();
  const read = () =>
    run("read", async () => {
      setError("");
      try {
        setText(await readPicture(file));
      } catch (e) {
        setError(problem(e));
      }
    });
  if (!text)
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <p>
          This picture will be sent to an AI service to be read. Don&apos;t use it for ID cards, bank papers or other
          private pages.
        </p>
        <ErrorText>{error}</ErrorText>
        <button type="button" className="btn btn-main min-h-13" disabled={Boolean(busy)} onClick={read}>
          {busy ? <Spinner /> : null} {busy ? "Reading…" : "Read the text"}
        </button>
      </div>
    );
  return (
    <div className="grid gap-4">
      <label className="block text-sm font-semibold">
        Text
        <textarea
          className="field mt-1 field-sizing-content min-h-60 font-normal"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="max-w-sm">
        <TextField label="File name" value={title} onChange={setTitle} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-main"
          onClick={async () =>
            toast((await copyText(text)) ? "Copied." : "Copying was blocked. Select the text and copy it.")
          }
        >
          <Copy size={18} aria-hidden /> Copy text
        </button>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            const f = asFile(await textToDocx([text]), `${title || "text"}.docx`);
            download(f, f.name);
            onMade(f);
          }}
        >
          <FileType2 size={18} aria-hidden /> Word file
        </button>
      </div>
      <p className="text-sm text-muted">Compare names, dates and numbers with the picture. Reading can go wrong.</p>
    </div>
  );
}
