"use client";

import { Archive, ArrowLeft, ArrowRight, Download, RotateCw, Scissors, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { showSize } from "@/lib/media/bytes";
import { readPages } from "@/lib/media/geometry";
import { asFile, baseName, FileError, isImage, isPdf, toBlob } from "@/lib/media/image";
import { buildPdf, eachPage, openPdf, pictureToPdf, squeeze, type OpenPdf, type PageRef } from "@/lib/media/pdf";
import { download } from "@/lib/send";
import { FileDrop } from "../file-drop";
import { ErrorText, Segmented, Spinner, toast, useBusy } from "../ui";
import { NumberField } from "./image-studio";
import { zipFiles } from "./zip";

type Tile = PageRef & { key: string; url: string };
const limits = [100, 200, 300, 500, 1000];
let serial = 0;

type Props = { files: File[]; first: "merge" | "organise" | "compress" | "images"; onMade: (f: File) => void };

/** Joins, splits, arranges and shrinks PDFs. Pictures can be mixed in. */
export function PdfStudio({ files, first, onMade }: Props) {
  const docs = useRef<OpenPdf[]>([]);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [paper, setPaper] = useState<"a4" | "same">("a4");
  const [numbers, setNumbers] = useState(false);
  const [pages, setPages] = useState("");
  const [maxKB, setMaxKB] = useState(first === "compress" ? "300" : "");
  const [step, setStep] = useState("");
  const [result, setResult] = useState<{ file: File; note: string; warn: boolean } | null>(null);
  const [busy, run] = useBusy();
  const started = useRef(false);
  const urls = useRef<string[]>([]);

  const add = async (list: File[]) => {
    setAdding(true);
    setError("");
    setResult(null);
    for (const f of list) {
      try {
        if (!isPdf(f) && !isImage(f)) throw new FileError(`${f.name}: add a PDF or a picture.`);
        const opened = isPdf(f) ? await openPdf(f) : await pictureToPdf(f, paper);
        const doc = docs.current.push(opened) - 1;
        await eachPage(opened.bytes, 260, async (canvas, page) => {
          const url = URL.createObjectURL(await toBlob(canvas, "image/jpeg", 0.75));
          urls.current.push(url);
          setTiles((t) => [...t, { doc, page, turn: 0, url, key: `p${serial++}` }]);
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "That file couldn't be opened.");
      }
    }
    setAdding(false);
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    add(files);
    // Runs once with the files the person arrived with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const edit = (next: Tile[]) => {
    setTiles(next);
    setResult(null);
  };
  const swap = (i: number, by: number) => {
    const next = [...tiles];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    edit(next);
  };
  const chosen = () => {
    if (!pages.trim()) return tiles;
    const wanted = readPages(pages, tiles.length);
    if (!wanted) throw new FileError(`Write pages like 1-3, 5. This file has ${tiles.length}.`);
    return wanted.map((i) => tiles[i]);
  };
  const name = () => baseName(docs.current[tiles[0]?.doc ?? 0]?.name ?? "document");

  const make = () =>
    run("make", async () => {
      const list = chosen();
      const untouched =
        docs.current.length === 1 &&
        !numbers &&
        list.length === docs.current[0].pages &&
        list.every((t, i) => t.page === i && !t.turn);
      let bytes = untouched ? docs.current[0].bytes : await buildPdf(docs.current, list, { numbers });
      let note = "";
      let warn = false;
      const limit = Number(maxKB);
      if (limit) {
        const before = bytes.length;
        const done = await squeeze(bytes, limit, setStep);
        bytes = new Uint8Array(await done.blob.arrayBuffer());
        if (!done.reached) {
          warn = true;
          note = `${showSize(bytes.length)} is the smallest that stays readable. Remove pages, or allow a larger file.`;
        } else if (done.how === "already") note = "It was already under the limit, so nothing was changed.";
        else if (done.how === "flattened") {
          warn = true;
          note = `From ${showSize(before)}. The pages were redrawn as pictures to fit. Open it and check that small text is clear.`;
        } else note = `From ${showSize(before)}. The text stays sharp and can still be selected.`;
        setStep("");
      }
      const file = asFile(
        new Blob([bytes], { type: "application/pdf" }),
        `${name()}-${first === "compress" ? "small" : "new"}.pdf`,
      );
      setResult({ file, note, warn });
      onMade(file);
    });
  const separate = () =>
    run("split", async () => {
      const list = chosen();
      const out: Record<string, Blob> = {};
      for (const [i, t] of list.entries())
        out[`${name()}-page-${String(i + 1).padStart(2, "0")}.pdf`] = new Blob([await buildPdf(docs.current, [t])], {
          type: "application/pdf",
        });
      download(await zipFiles(out), `${name()}-pages.zip`);
      toast("Saved to your downloads.");
    });

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <FileDrop
          compact
          multiple
          title="Add more files"
          hint="PDFs or pictures"
          accept="application/pdf,.pdf,image/*,.heic,.heif"
          busy={adding}
          busyText="Opening…"
          onFiles={add}
        />
        <ErrorText>{error}</ErrorText>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {tiles.map((t, i) => (
            <li
              key={t.key}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const from = Number(e.dataTransfer.getData("text/plain"));
                if (!Number.isInteger(from) || !tiles[from]) return;
                e.preventDefault();
                const next = [...tiles];
                next.splice(i, 0, ...next.splice(from, 1));
                edit(next);
              }}
              className="min-w-0 rounded-xl border border-line bg-surface p-2"
            >
              <div className="grid aspect-3/4 place-items-center overflow-hidden rounded-lg bg-[#dfe6f1]">
                {}
                <img
                  src={t.url}
                  alt={`Page ${i + 1}`}
                  draggable={false}
                  className="max-h-full max-w-full shadow"
                  style={{ transform: `rotate(${t.turn}deg) scale(${t.turn % 180 ? 0.74 : 1})` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="pl-1 text-sm font-bold tabular-nums">{i + 1}</span>
                <div className="flex">
                  <Small
                    label={`Move page ${i + 1} earlier`}
                    disabled={!i}
                    onClick={() => swap(i, -1)}
                    icon={<ArrowLeft size={17} />}
                  />
                  <Small
                    label={`Move page ${i + 1} later`}
                    disabled={i === tiles.length - 1}
                    onClick={() => swap(i, 1)}
                    icon={<ArrowRight size={17} />}
                  />
                  <Small
                    label={`Turn page ${i + 1}`}
                    onClick={() => edit(tiles.map((x) => (x === t ? { ...x, turn: (x.turn + 90) % 360 } : x)))}
                    icon={<RotateCw size={17} />}
                  />
                  <Small
                    label={`Remove page ${i + 1}`}
                    onClick={() => edit(tiles.filter((x) => x !== t))}
                    icon={<Trash2 size={17} />}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
        {!tiles.length && !adding ? (
          <p className="mt-6 text-center text-muted">No pages yet. Add a file above.</p>
        ) : null}
      </div>

      <div className="grid min-w-0 content-start gap-5">
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-semibold">
            Largest size {first === "compress" ? "" : <span className="font-normal text-muted">(optional)</span>}
          </legend>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {limits.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={maxKB === String(l)}
                onClick={() => {
                  setMaxKB(String(l));
                  setResult(null);
                }}
                className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold aria-pressed:border-accent aria-pressed:bg-[#f4f7ff] aria-pressed:text-accent-dark"
              >
                {l === 1000 ? "1 MB" : `${l} KB`}
              </button>
            ))}
          </div>
          <NumberField
            label="Or type it, in KB"
            value={maxKB}
            onChange={(v) => {
              setMaxKB(v);
              setResult(null);
            }}
          />
        </fieldset>
        <label className="block text-sm font-semibold">
          Pages to keep <span className="font-normal text-muted">(optional)</span>
          <input
            className="field mt-1 font-normal"
            placeholder="e.g. 1-3, 5"
            value={pages}
            onChange={(e) => {
              setPages(e.target.value);
              setResult(null);
            }}
          />
        </label>
        {first === "images" ? (
          <Segmented
            label="Page size for pictures you add next"
            value={paper}
            options={[
              { id: "a4", name: "A4" },
              { id: "same", name: "Picture's own" },
            ]}
            onChange={setPaper}
          />
        ) : null}
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={numbers}
            onChange={(e) => {
              setNumbers(e.target.checked);
              setResult(null);
            }}
          />
          Add page numbers
        </label>
        <button
          type="button"
          className="btn btn-main min-h-13"
          disabled={Boolean(busy) || adding || !tiles.length}
          onClick={make}
        >
          {busy === "make" ? <Spinner /> : null} {busy === "make" ? step || "Working…" : "Make the PDF"}
        </button>
        {result ? (
          <div role="status" className="rounded-xl border border-line bg-bg p-4">
            <p className="font-semibold">
              Ready: {showSize(result.file.size)},{" "}
              {tiles.length && !pages.trim()
                ? `${tiles.length} ${tiles.length === 1 ? "page" : "pages"}`
                : "chosen pages"}
            </p>
            {result.note ? (
              <p className={`mt-1 text-sm ${result.warn ? "font-medium text-warn" : "text-muted"}`}>{result.note}</p>
            ) : null}
            <button
              type="button"
              className="btn btn-main mt-3 w-full"
              onClick={() => download(result.file, result.file.name)}
            >
              <Download size={18} aria-hidden /> Download PDF
            </button>
          </div>
        ) : null}
        {tiles.length > 1 ? (
          <button type="button" className="btn" disabled={Boolean(busy)} onClick={separate}>
            {busy === "split" ? <Spinner /> : <Scissors size={18} aria-hidden />} Save each page as its own PDF
            <Archive size={16} aria-hidden className="text-muted" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Small({
  label,
  icon,
  ...rest
}: { label: string; icon: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid h-10 w-8 place-items-center rounded-lg hover:bg-soft disabled:opacity-30"
      {...rest}
    >
      {icon}
    </button>
  );
}
