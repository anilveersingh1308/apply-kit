"use client";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  PenLine,
  Signature,
  Square,
  Trash2,
  Type,
} from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { keep, useKept } from "@/lib/carry";
import { clearWhite, inkPicture } from "@/lib/media/auto";
import { showSize } from "@/lib/media/bytes";
import { asFile, baseName, cut, encode, FileError, isPdf, openPicture, scaled, whole } from "@/lib/media/image";
import { eachPage, markPdf, openPdf, paintMark, pictureToPdf, type Mark, type OpenPdf } from "@/lib/media/pdf";
import { download } from "@/lib/send";
import { FileDrop } from "../file-drop";
import { ErrorText, Panel, Spinner, toast, useBusy } from "../ui";
import { DrawPad } from "./draw-pad";

type Props = { file: File; mode: "sign" | "hide"; onMade: (f: File) => void };
let serial = 0;
const between = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));
const today = () => {
  const d = new Date();
  return [d.getDate(), d.getMonth() + 1, d.getFullYear()].map((n) => String(n).padStart(2, "0")).join("-");
};

/** Signature, words and black boxes on a PDF or a picture. */
export function MarkStudio({ file, mode, onMade }: Props) {
  const kept = useKept();
  const [pdf, setPdf] = useState<OpenPdf | null>(null);
  const [view, setView] = useState<{ page: number; canvas: HTMLCanvasElement } | null>(null);
  const [page, setPage] = useState(0);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [chosen, setChosen] = useState("");
  const [signing, setSigning] = useState(false);
  const [remember, setRemember] = useState(false);
  const [everyPage, setEveryPage] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<File | null>(null);
  const [busy, run] = useBusy();
  const sheet = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number; mark: Mark; size: boolean } | null>(null);
  const drawing = useRef<{ id: string; x: number; y: number } | null>(null);
  const picture = !isPdf(file);

  useEffect(() => {
    let live = true;
    (picture ? pictureToPdf(file, "same") : openPdf(file)).then(
      (p) => live && setPdf(p),
      (e: Error) => live && setError(e.message),
    );
    return () => void (live = false);
  }, [file, picture]);

  useEffect(() => {
    if (!pdf) return;
    let live = true;
    eachPage(pdf.bytes, 1100, (canvas) => live && setView({ page, canvas }), [page]).catch(
      () => live && setError("This page couldn't be drawn."),
    );
    return () => void (live = false);
  }, [pdf, page]);

  // Marks are painted by the same code that writes the file, so the screen shows the true result.
  useEffect(() => {
    const c = sheet.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !view) return;
    c.width = view.canvas.width;
    c.height = view.canvas.height;
    ctx.drawImage(view.canvas, 0, 0);
    for (const m of marks) if (m.page === view.page) paintMark(ctx, m, c.width, c.height);
  }, [view, marks]);

  const change = (next: Mark[]) => {
    setMarks(next);
    setResult(null);
  };
  type NewMark = { kind: "image"; image: HTMLCanvasElement } | { kind: "text"; text: string } | { kind: "hide" };
  const add = (m: NewMark, w: number, h: number) => {
    const id = `m${serial++}`;
    // Each new mark starts a little lower than the last, so none is hidden behind another.
    const n = marks.filter((x) => x.page === page).length;
    const place =
      mode === "hide"
        ? { x: 0.3, y: between(0.3 + n * 0.08, 0, 0.9) }
        : { x: 0.6, y: between(0.72 + n * 0.07, 0, 0.95 - h) };
    change([...marks, { ...m, ...place, id, page, w, h }]);
    setChosen(id);
  };
  const shape = view ? view.canvas.width / view.canvas.height : 0.7;
  const addSignature = async (f: File) => {
    const clean = inkPicture(await openPicture(f), "blue", 0.5);
    if (!clean.box)
      throw new FileError("No ink was found. Take the photo closer, in good light, on plain white paper.");
    const { w, h } = clean.box;
    const image = clearWhite(cut(clean.canvas, clean.box, { width: w, height: h }, "#ffffff"));
    add({ kind: "image", image }, 0.26, Math.min(0.2, (0.26 * shape * h) / w));
    setSigning(false);
    if (remember && !(await keep("signature", f))) toast("This browser couldn't keep your signature.", true);
  };
  const tryAdd = (f: File) => run("sign", () => addSignature(f));

  // Fast movements can arrive before the screen is redrawn, so each change starts from the newest state.
  const update = (id: string, part: Partial<Pick<Mark, "x" | "y" | "w" | "h">>) => {
    setMarks((all) => all.map((m) => (m.id === id ? ({ ...m, ...part } as Mark) : m)));
    setResult(null);
  };
  const spot = (e: PointerEvent<HTMLCanvasElement>) => {
    const area = e.currentTarget.getBoundingClientRect();
    return {
      x: between((e.clientX - area.left) / area.width, 0, 1),
      y: between((e.clientY - area.top) / area.height, 0, 1),
    };
  };
  /** In "hide" mode a box is drawn straight onto the page. */
  const draw = {
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      drawing.current = { id: `m${serial++}`, ...spot(e) };
    },
    onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => {
      const d = drawing.current;
      if (!d) return;
      const p = spot(e);
      const box: Mark = {
        kind: "hide",
        id: d.id,
        page,
        x: Math.min(d.x, p.x),
        y: Math.min(d.y, p.y),
        w: Math.max(0.004, Math.abs(p.x - d.x)),
        h: Math.max(0.004, Math.abs(p.y - d.y)),
      };
      setMarks((all) => [...all.filter((m) => m.id !== d.id), box]);
      setChosen(d.id);
      setResult(null);
    },
    onPointerUp: () => {
      const id = drawing.current?.id;
      drawing.current = null;
      // A tap without a movement leaves no tiny box behind.
      setMarks((all) => all.filter((m) => m.id !== id || (m.w > 0.012 && m.h > 0.006)));
    },
    onPointerCancel: () => (drawing.current = null),
  };

  const save = () =>
    run("save", async () => {
      if (!pdf) return;
      const all = everyPage
        ? Array.from({ length: pdf.pages }, (_, p) =>
            marks.filter((m) => m.page === page).map((m) => ({ ...m, page: p })),
          ).flat()
        : marks;
      const blob = await markPdf(pdf.bytes, all);
      let made = asFile(blob, `${baseName(file.name)}-${mode === "hide" ? "safe" : "signed"}.pdf`);
      if (picture) {
        // A picture comes back as a picture. The PDF is offered as well.
        const opened = await openPicture(file);
        const canvas = cut(opened, whole(opened), opened, "#ffffff");
        const ctx = canvas.getContext("2d");
        if (ctx) for (const m of all) paintMark(ctx, m, canvas.width, canvas.height);
        const jpg = await encode(scaled(canvas, Math.min(1, 3000 / Math.max(canvas.width, canvas.height))), {
          format: "jpg",
          fixedSize: true,
        });
        made = asFile(jpg.blob, `${baseName(file.name)}-${mode === "hide" ? "safe" : "signed"}.jpg`);
        setPdfToo(asFile(blob, made.name.replace(/jpg$/, "pdf")));
      }
      setResult(made);
      onMade(made);
    });
  const [pdfToo, setPdfToo] = useState<File | null>(null);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!pdf || !view)
    return (
      <p className="flex min-h-40 items-center justify-center gap-2 font-semibold text-muted">
        <Spinner /> Opening…
      </p>
    );
  const current = marks.find((m) => m.id === chosen);

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
        <div className="rounded-xl bg-[#dfe6f1] p-3">
          <div ref={box} className="relative mx-auto w-fit max-w-full select-none">
            <canvas
              ref={sheet}
              role="img"
              aria-label={`Page ${page + 1} with your changes`}
              className={`block h-auto max-h-[76vh] w-auto max-w-full shadow ${mode === "hide" ? "cursor-crosshair touch-none" : ""}`}
              {...(mode === "hide" ? draw : {})}
            />
            {marks
              .filter((m) => m.page === view.page)
              .map((m) => (
                <div
                  key={m.id}
                  role="group"
                  tabIndex={0}
                  aria-label={`${m.kind === "hide" ? "Black box" : m.kind === "text" ? m.text : "Signature"}. Arrow keys move it, Shift with an arrow changes its size, Delete removes it.`}
                  className={`absolute cursor-move touch-none ${chosen === m.id ? "border-2 border-accent" : "border border-dashed border-accent/60"}`}
                  style={{
                    left: `${m.x * 100}%`,
                    top: `${m.y * 100}%`,
                    width: `${m.w * 100}%`,
                    height: `${m.h * 100}%`,
                  }}
                  onFocus={() => setChosen(m.id)}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    from.current = {
                      x: e.clientX,
                      y: e.clientY,
                      mark: m,
                      size: (e.target as HTMLElement).dataset.size === "1",
                    };
                    setChosen(m.id);
                  }}
                  onPointerMove={(e) => {
                    const s = from.current;
                    const area = box.current?.getBoundingClientRect();
                    if (!s || !area || s.mark.id !== m.id) return;
                    const dx = (e.clientX - s.x) / area.width;
                    const dy = (e.clientY - s.y) / area.height;
                    if (!s.size)
                      return update(m.id, {
                        x: between(s.mark.x + dx, 0, 1 - m.w),
                        y: between(s.mark.y + dy, 0, 1 - m.h),
                      });
                    const w = between(s.mark.w + dx, 0.02, 1 - m.x);
                    // A signature keeps its shape; boxes and words can take any.
                    const h = m.kind === "image" ? (s.mark.h * w) / s.mark.w : between(s.mark.h + dy, 0.008, 1 - m.y);
                    update(m.id, { w, h });
                  }}
                  onPointerUp={() => (from.current = null)}
                  onPointerCancel={() => (from.current = null)}
                  onKeyDown={(e) => {
                    if (e.key === "Delete" || e.key === "Backspace") return change(marks.filter((x) => x.id !== m.id));
                    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                    if (!way) return;
                    e.preventDefault();
                    if (e.shiftKey)
                      update(m.id, {
                        w: between(m.w + way[0] * 0.01, 0.02, 1 - m.x),
                        h: between(m.h + way[1] * 0.006, 0.008, 1 - m.y),
                      });
                    else
                      update(m.id, {
                        x: between(m.x + way[0] * 0.01, 0, 1 - m.w),
                        y: between(m.y + way[1] * 0.007, 0, 1 - m.h),
                      });
                  }}
                >
                  <span
                    data-size="1"
                    aria-hidden
                    className="absolute -right-4 -bottom-4 grid size-8 cursor-nwse-resize place-items-center"
                  >
                    <span data-size="1" className="size-4 rounded-full border-2 border-white bg-accent" />
                  </span>
                </div>
              ))}
          </div>
        </div>
        {pdf.pages > 1 ? (
          <div className="mt-3 flex items-center justify-center gap-3">
            <button
              type="button"
              className="btn"
              aria-label="Previous page"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <span className="font-semibold tabular-nums">
              {page + 1} / {pdf.pages}
            </span>
            <button
              type="button"
              className="btn"
              aria-label="Next page"
              disabled={page === pdf.pages - 1}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid min-w-0 content-start gap-3">
        {mode === "hide" ? (
          <>
            <p className="text-sm text-muted">
              Draw over each private detail with your finger or mouse. You can move a box, or drag its corner.
            </p>
            <button type="button" className="btn" onClick={() => add({ kind: "hide" }, 0.3, 0.035)}>
              <Square size={18} fill="currentColor" aria-hidden /> Add a black box
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              Add what you need, then drag it into place. Drag its corner to change the size.
            </p>
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy)}
              onClick={() => (kept.signature ? tryAdd(kept.signature) : setSigning(true))}
            >
              <Signature size={18} aria-hidden /> {kept.signature ? "Add my saved signature" : "Add my signature"}
            </button>
            {kept.signature ? (
              <button type="button" className="btn btn-quiet" onClick={() => setSigning(true)}>
                <PenLine size={18} aria-hidden /> Use another signature
              </button>
            ) : null}
            <button
              type="button"
              className="btn"
              onClick={() => add({ kind: "text", text: "Self attested" }, 0.22, 0.026)}
            >
              <Type size={18} aria-hidden /> Self attested
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => add({ kind: "text", text: `Date: ${today()}` }, 0.22, 0.026)}
            >
              <CalendarDays size={18} aria-hidden /> Today&apos;s date
            </button>
            <button type="button" className="btn" onClick={() => add({ kind: "text", text: "Your text" }, 0.26, 0.026)}>
              <Type size={18} aria-hidden /> Other words
            </button>
          </>
        )}
        {current?.kind === "text" ? (
          <label className="block text-sm font-semibold">
            Words
            <textarea
              rows={2}
              maxLength={300}
              className="field mt-1 font-normal"
              value={current.text}
              onChange={(e) =>
                change(
                  marks.map((m) => (m.id === current.id && m.kind === "text" ? { ...m, text: e.target.value } : m)),
                )
              }
            />
          </label>
        ) : null}
        {current ? (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => change(marks.filter((m) => m.id !== current.id))}
          >
            <Trash2 size={18} aria-hidden /> Remove the chosen one
          </button>
        ) : null}
        {mode === "sign" && pdf.pages > 1 ? (
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="size-5 accent-accent"
              checked={everyPage}
              onChange={(e) => {
                setEveryPage(e.target.checked);
                setResult(null);
              }}
            />
            Put these on every page
          </label>
        ) : null}
        <button
          type="button"
          className="btn btn-main min-h-13"
          disabled={!marks.length || Boolean(busy)}
          onClick={save}
        >
          {busy === "save" ? <Spinner /> : null} Make the copy
        </button>
        {result ? (
          <div role="status" className="rounded-xl border border-line bg-bg p-4">
            <p className="font-semibold">Ready: {showSize(result.size)}</p>
            <p className="mt-1 text-sm text-muted">
              {mode === "hide"
                ? "Nothing is left under the boxes. Open it once and check every page."
                : "Your original file wasn't changed."}
            </p>
            <button type="button" className="btn btn-main mt-3 w-full" onClick={() => download(result, result.name)}>
              <Download size={18} aria-hidden /> Download {picture ? "JPG" : "PDF"}
            </button>
            {picture && pdfToo ? (
              <button type="button" className="btn mt-2 w-full" onClick={() => download(pdfToo, pdfToo.name)}>
                <Download size={18} aria-hidden /> Download PDF
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <Panel open={signing} title="Your signature" onClose={() => setSigning(false)}>
        <FileDrop
          title="Add a photo of your signature"
          hint="Black or blue ink on white paper"
          accept="image/*,.heic,.heif"
          busy={busy === "sign"}
          busyText="Cleaning it…"
          onFile={tryAdd}
        />
        <p className="my-4 text-center text-sm font-semibold text-muted">or draw it</p>
        <DrawPad onDone={tryAdd} />
        <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          Keep my signature on this device for next time
        </label>
      </Panel>
    </div>
  );
}
