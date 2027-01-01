"use client";

import { CircleAlert, CircleCheck, Download, RotateCcw, RotateCw, UserRoundSearch } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { specPixels, type FileSpec } from "@/lib/forms/forms";
import { clearWhite, firstCrop, inkPicture, isInk, type Kind } from "@/lib/media/auto";
import { fromPixels, showSize, toPixels, type Unit } from "@/lib/media/bytes";
import { keepInside, largest, type Rect } from "@/lib/media/geometry";
import {
  addStrip,
  asFile,
  baseName,
  cut,
  encode,
  openPicture,
  rotate,
  type ImageFormat,
  type Made,
} from "@/lib/media/image";
import type { Ink } from "@/lib/media/ink";
import { download } from "@/lib/send";
import { ErrorText, Segmented, Spinner } from "../ui";
import { CropStage } from "./crop-stage";

type Ground = "keep" | "white" | "blue" | "grey" | "clear";
const colours: Record<Ground, string | null> = {
  keep: null,
  white: "#ffffff",
  blue: "#d6e6f7",
  grey: "#e9ebee",
  clear: null,
};
const grounds: { id: Ground; name: string }[] = [
  { id: "keep", name: "Keep" },
  { id: "white", name: "White" },
  { id: "blue", name: "Blue" },
  { id: "grey", name: "Grey" },
  { id: "clear", name: "Clear" },
];
const ratios: [string, number | null][] = [
  ["Free", null],
  ["1 : 1", 1],
  ["4 : 5", 4 / 5],
  ["3 : 4", 3 / 4],
  ["35 : 45", 35 / 45],
  ["4 : 3", 4 / 3],
  ["16 : 9", 16 / 9],
  ["4 : 1", 4],
];
export const photoSizes: { name: string; mm: [number, number] }[] = [
  { name: "3.5 × 4.5 cm", mm: [35, 45] },
  { name: "2 × 2 inch", mm: [50.8, 50.8] },
  { name: "2.5 × 3.5 cm", mm: [25, 35] },
  { name: "5 × 7 cm", mm: [50, 70] },
];
const formats: { id: ImageFormat; name: string }[] = [
  { id: "jpg", name: "JPG" },
  { id: "png", name: "PNG" },
  { id: "webp", name: "WebP" },
];
const units = [
  { id: "px", name: "px" },
  { id: "cm", name: "cm" },
  { id: "mm", name: "mm" },
  { id: "in", name: "inch" },
] as const;

type Props = {
  file: File;
  kind?: Kind;
  /** With a form's rule the size is fixed and only the crop is open. */
  spec?: FileSpec;
  noEdits?: string;
  start: "crop" | "resize" | "photo" | "ink" | "background";
  onMade?: (f: File) => void;
  /** Replaces the download button, for example inside a form kit. */
  use?: { name: string; go: (f: File, made: Made) => void };
};

const num = (s: string) => Math.max(0, Number(s.replace(",", ".")) || 0);

/** One editor for photos, signatures and any other picture. */
export function ImageStudio({ file, kind, spec, noEdits, start, onMade, use }: Props) {
  const ink = isInk(kind);
  const photo = kind === "photo";
  const fixed = spec ? specPixels(spec) : null;

  const [original, setOriginal] = useState<HTMLCanvasElement | null>(null);
  const [shown, setShown] = useState<{ canvas: HTMLCanvasElement; key: string } | null>(null);
  const picture = shown?.canvas ?? null;
  const [rect, setRect] = useState<Rect | null>(null);
  const [turn, setTurn] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [ground, setGround] = useState<Ground>(start === "background" ? "white" : "keep");
  const [inkColour, setInkColour] = useState<Ink>(kind === "thumb" ? "original" : "black");
  const [strength, setStrength] = useState(50);
  const [ratio, setRatio] = useState<number | null>(fixed ? fixed[0] / fixed[1] : photo ? 35 / 45 : ink ? 7 / 3 : null);
  const [unit, setUnit] = useState<Unit>(photo ? "cm" : "px");
  const [width, setWidth] = useState(photo ? "3.5" : ink ? "140" : "");
  const [height, setHeight] = useState(photo ? "4.5" : ink ? "60" : "");
  const [dpi, setDpi] = useState(String(spec?.dpi ?? (photo ? 300 : 200)));
  const [minKB, setMinKB] = useState(spec?.minKB ? String(spec.minKB) : ink && !spec ? "10" : "");
  const [maxKB, setMaxKB] = useState(spec?.maxKB ? String(spec.maxKB) : ink && !spec ? "20" : "");
  const [format, setFormat] = useState<ImageFormat>("jpg");
  const [strip, setStrip] = useState({ on: false, name: "", date: "" });
  const [faces, setFaces] = useState<number | null>(null);
  const [made, setMade] = useState<{ made: Made; url: string; file: File; key: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("Opening…");
  const placed = useRef("");
  const paper = useRef<Rect | null>(null);

  useEffect(() => {
    let live = true;
    openPicture(file).then(
      (c) => live && setOriginal(c),
      (e: Error) => live && (setError(e.message), setBusy("")),
    );
    return () => void (live = false);
  }, [file]);

  const look = JSON.stringify([turn, tilt, ground, inkColour, strength]);
  // Everything that changes the picture itself: turning, cleaning ink, a new background.
  useEffect(() => {
    if (!original) return;
    let live = true;
    const timer = setTimeout(
      async () => {
        setBusy(ground === "keep" ? "Working…" : "Finding the person…");
        setError("");
        try {
          let next = rotate(original, turn + tilt, ink || ground === "keep" ? "#ffffff" : null);
          let box: Rect | null = null;
          if (ink) ({ canvas: next, box } = inkPicture(next, inkColour, strength / 100));
          else if (ground !== "keep") {
            const { newBackground } = await import("@/lib/media/person");
            next = await newBackground(next, colours[ground]);
          }
          if (!live) return;
          if (ink && !box) setError("No ink was found. Take the photo closer, in good light, on plain white paper.");
          // The crop is placed again only when the picture's shape changed, so the person's own crop is kept.
          const shape = `${turn}/${tilt}`;
          if (placed.current !== shape) {
            const first = await firstCrop(next, kind, ratio, box, spec?.head);
            if (!live) return;
            const room = withRoom(next, first.rect);
            next = room.picture;
            paper.current = room.paper;
            setRect(room.rect);
            setFaces(first.faces);
            placed.current = shape;
            if (!width && !spec && !photo && !ink) {
              setWidth(String(next.width));
              setHeight(String(next.height));
            }
          } else if (paper.current) {
            const p = paper.current;
            next = cut(next, p, { width: p.w, height: p.h }, "#ffffff");
          }
          setShown({ canvas: next, key: look });
        } catch (e) {
          if (live) setError(e instanceof Error ? e.message : "That didn't work. Try another picture.");
          if (live && ground !== "keep") setGround("keep");
        } finally {
          if (live) setBusy("");
        }
      },
      tilt || ink ? 180 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The crop's own settings are read once here and must not restart this work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, turn, tilt, ground, inkColour, strength]);

  const density = Math.min(1200, Math.max(30, num(dpi) || 200));
  const size = useCallback((): { width: number; height: number; fixed: boolean } | null => {
    if (!rect) return null;
    if (fixed) return { width: fixed[0], height: fixed[1], fixed: true };
    if (spec || start === "crop" || start === "background") return { width: rect.w, height: rect.h, fixed: false };
    const w = num(width) ? toPixels(num(width), unit, density) : 0;
    const h = num(height) ? toPixels(num(height), unit, density) : 0;
    if (!w && !h) return { width: rect.w, height: rect.h, fixed: false };
    return { width: w || (h * rect.w) / rect.h, height: h || (w * rect.h) / rect.w, fixed: true };
  }, [rect, fixed, spec, start, width, height, unit, density]);

  // The finished file is always ready, so its true size is on screen before anyone downloads it.
  const settings = JSON.stringify([rect, size(), minKB, maxKB, format, strip, dpi, ground]);
  useEffect(() => {
    // While the picture is still being changed there is nothing to save yet.
    if (!picture || !rect || shown?.key !== look) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const out = size();
        if (!out) return;
        if (out.width > 12000 || out.height > 12000 || out.width * out.height > 40_000_000)
          throw new Error("That size is too large. Use a smaller width and height.");
        if (num(minKB) && num(maxKB) && num(minKB) >= num(maxKB))
          throw new Error("The smallest KB must be lower than the largest KB.");
        const clear = format !== "jpg" && ground === "clear";
        let result = cut(picture, rect, out, clear ? null : "#ffffff");
        if (strip.on) result = addStrip(result, [strip.name, strip.date]);
        if (clear && ink) result = clearWhite(result);
        const m = await encode(result, {
          format,
          minKB: num(minKB) || undefined,
          maxKB: num(maxKB) || undefined,
          dpi: density,
          fixedSize: out.fixed,
        });
        if (!live) return;
        const f = asFile(m.blob, `${spec?.id ?? `${baseName(file.name)}-${m.width}x${m.height}`}.${format}`);
        setMade({ made: m, url: URL.createObjectURL(m.blob), file: f, key: look + settings });
        setError("");
      } catch (e) {
        if (!live) return;
        setMade(null);
        setError(e instanceof Error ? e.message : "The picture couldn't be saved.");
      }
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picture, settings, look]);
  useEffect(() => () => void (made && URL.revokeObjectURL(made.url)), [made]);

  const changeRatio = (r: number | null) => {
    setRatio(r);
    if (picture && rect) setRect(r ? reshape(rect, r, picture) : rect);
  };
  const changeSize = (w: string, h: string) => {
    setWidth(w);
    setHeight(h);
    if (num(w) && num(h)) changeRatio(num(w) / num(h));
  };
  const changeUnit = (next: Unit) => {
    const convert = (v: string) => (num(v) ? String(fromPixels(toPixels(num(v), unit, density), next, density)) : "");
    setWidth(convert(width));
    setHeight(convert(height));
    setUnit(next);
  };

  if (!picture || !rect)
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <p className="flex min-h-40 items-center justify-center gap-2 font-semibold text-muted">
        <Spinner /> {busy || "Opening…"}
      </p>
    );

  // The button waits until the file on offer matches everything on the screen.
  const current = made?.key === look + settings;
  const small = made && rect.w < made.made.width * 0.7;
  const showSizes = !spec && start !== "crop" && start !== "background";

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <CropStage picture={picture} rect={rect} ratio={ratio} onChange={setRect} oval={photo} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => setTurn((turn + 270) % 360)}>
            <RotateCcw size={18} aria-hidden /> <span className="sr-only">Turn </span>Left
          </button>
          <button type="button" className="btn" onClick={() => setTurn((turn + 90) % 360)}>
            <RotateCw size={18} aria-hidden /> <span className="sr-only">Turn </span>Right
          </button>
          {photo ? (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const first = await firstCrop(picture, "photo", ratio, null, spec?.head);
                setRect(first.rect);
                setFaces(first.faces);
              }}
            >
              <UserRoundSearch size={18} aria-hidden /> Find my face
            </button>
          ) : null}
          <label className="flex min-w-52 flex-1 items-center gap-3 text-sm font-semibold">
            Tilt
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={tilt}
              onChange={(e) => setTilt(Number(e.target.value))}
              className="h-11 min-w-0 flex-1 accent-accent"
            />
            <span className="w-11 text-right tabular-nums">{tilt}°</span>
          </label>
          {busy ? (
            <span role="status" className="flex items-center gap-2 text-sm text-muted">
              <Spinner size={16} /> {busy}
            </span>
          ) : null}
        </div>
        {photo && faces !== 1 && faces !== null ? (
          <p className="mt-2 text-sm font-medium text-warn">
            {faces === 0
              ? "We couldn't find a face. Move the box so the head fits the dotted shape."
              : "More than one face was found. Only you should be in the photo."}
          </p>
        ) : null}
        {small ? (
          <p className="mt-2 text-sm font-medium text-warn">
            This part of the picture is small, so it may look soft. Use a larger original if you can.
          </p>
        ) : null}
      </div>

      <div className="grid min-w-0 content-start gap-5">
        {!fixed && !photo && !ink ? (
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">Shape</legend>
            <div className="flex flex-wrap gap-1.5">
              {ratios.map(([name, r]) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={ratio === r}
                  onClick={() => changeRatio(r)}
                  className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold aria-pressed:border-accent aria-pressed:bg-[#f4f7ff] aria-pressed:text-accent-dark"
                >
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        {photo && !spec ? (
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">Common sizes</legend>
            <div className="flex flex-wrap gap-1.5">
              {photoSizes.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold hover:border-muted"
                  onClick={() => {
                    setUnit("cm");
                    changeSize(String(s.mm[0] / 10), String(s.mm[1] / 10));
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        {ink ? (
          <div className="grid gap-3">
            <Segmented
              label="Ink"
              value={inkColour}
              onChange={setInkColour}
              options={[
                { id: "black", name: "Black" },
                { id: "blue", name: "Blue" },
                { id: "original", name: "As it is" },
              ]}
            />
            <label className="text-sm font-semibold">
              Ink strength
              <input
                type="range"
                min={0}
                max={100}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="mt-1 h-11 w-full accent-accent"
              />
            </label>
          </div>
        ) : null}

        {showSizes ? (
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">Finished size</legend>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Width" value={width} onChange={(v) => changeSize(v, height)} />
              <NumberField label="Height" value={height} onChange={(v) => changeSize(width, v)} />
            </div>
            <div className="mt-2">
              <Segmented label="Unit" hideLabel value={unit} options={units} onChange={changeUnit} />
            </div>
          </fieldset>
        ) : null}

        {!spec ? (
          <fieldset className="grid min-w-0 grid-cols-3 gap-2">
            <legend className="mb-1.5 text-sm font-semibold">File limits, if the form gives any</legend>
            <NumberField label="From KB" value={minKB} onChange={setMinKB} />
            <NumberField label="To KB" value={maxKB} onChange={setMaxKB} />
            <NumberField label="DPI" value={dpi} onChange={setDpi} />
          </fieldset>
        ) : null}

        {photo || start === "background" ? (
          noEdits ? (
            <p className="rounded-xl bg-soft p-3 text-sm">{noEdits}</p>
          ) : (
            <Segmented
              label="Background"
              value={ground}
              options={grounds.filter((g) => g.id !== "clear" || !spec)}
              onChange={(g) => {
                setGround(g);
                if (g === "clear") setFormat("png");
              }}
            />
          )
        ) : null}
        {ink && !spec ? (
          <label className="relative flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="size-5 accent-accent"
              checked={ground === "clear"}
              onChange={(e) => {
                setGround(e.target.checked ? "clear" : "keep");
                setFormat(e.target.checked ? "png" : "jpg");
              }}
            />
            See-through background, for Word or PDF
          </label>
        ) : null}

        {photo && !noEdits ? (
          <details className="rounded-xl border border-line px-4">
            <summary className="flex min-h-12 items-center font-semibold">Name and date on the photo</summary>
            <div className="grid gap-3 pb-4">
              <p className="text-sm text-muted">Only if the form asks for it.</p>
              <TextField label="Name" value={strip.name} onChange={(name) => setStrip({ ...strip, name, on: true })} />
              <TextField
                label="Date of photo"
                placeholder="e.g. 31-12-2026"
                value={strip.date}
                onChange={(date) => setStrip({ ...strip, date, on: true })}
              />
            </div>
          </details>
        ) : null}

        {!spec ? <Segmented label="Save as" value={format} options={formats} onChange={setFormat} /> : null}

        <div className="rounded-xl border border-line bg-bg p-4" aria-live="polite">
          {made ? (
            <>
              <div className="flex items-start gap-4">
                {}
                <img
                  src={made.url}
                  alt="The finished picture"
                  className="max-h-32 max-w-28 border border-line bg-[repeating-conic-gradient(#e2e7ef_0_25%,#fff_0_50%)] bg-size-[14px_14px] object-contain"
                />
                <ul className="grid gap-1 text-sm">
                  <Fact ok>
                    {made.made.width} × {made.made.height} px
                    {unit !== "px" || spec?.mm
                      ? `, ${fromPixels(made.made.width, "cm", density)} × ${fromPixels(made.made.height, "cm", density)} cm`
                      : ""}
                  </Fact>
                  <Fact ok>
                    <b>{showSize(made.made.blob.size)}</b>
                    {num(maxKB) || num(minKB) ? ", inside the limits" : ""}
                  </Fact>
                  <Fact ok>
                    {format.toUpperCase()}, {density} DPI
                  </Fact>
                  {made.made.lowQuality ? <Fact>The limit is tight. Check that it still looks clear.</Fact> : null}
                </ul>
              </div>
              <button
                type="button"
                className="btn btn-main mt-4 w-full"
                disabled={Boolean(busy) || !current}
                onClick={() => {
                  if (use) return use.go(made.file, made.made);
                  download(made.file, made.file.name);
                  onMade?.(made.file);
                }}
              >
                {use ? null : <Download size={18} aria-hidden />} {use?.name ?? `Download ${format.toUpperCase()}`}
              </button>
            </>
          ) : error ? null : (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Spinner size={16} /> Preparing…
            </p>
          )}
          <ErrorText>{error}</ErrorText>
        </div>
      </div>
    </div>
  );
}

function Fact({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? (
        <CircleCheck size={17} className="mt-0.5 shrink-0 text-success" aria-hidden />
      ) : (
        <CircleAlert size={17} className="mt-0.5 shrink-0 text-warn" aria-hidden />
      )}
      <span>{children}</span>
    </li>
  );
}

type FieldProps = { label: string; value: string; onChange: (v: string) => void; placeholder?: string };
export function NumberField({ label, value, onChange, placeholder }: FieldProps) {
  return (
    <label className="block min-w-0 text-sm text-muted">
      {label}
      <input
        inputMode="decimal"
        className="field mt-1 text-ink"
        maxLength={7}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
      />
    </label>
  );
}
export function TextField({ label, value, onChange, placeholder }: FieldProps) {
  return (
    <label className="block min-w-0 text-sm font-semibold">
      {label}
      <input
        className="field mt-1 font-normal"
        maxLength={80}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Adds white paper around a picture when the crop reaches past its edge. */
function withRoom(picture: HTMLCanvasElement, r: Rect) {
  const left = Math.max(0, -r.x);
  const top = Math.max(0, -r.y);
  const right = Math.max(0, r.x + r.w - picture.width);
  const bottom = Math.max(0, r.y + r.h - picture.height);
  if (left + top + right + bottom < 1) return { picture, rect: r, paper: null };
  const all = { x: -left, y: -top, w: picture.width + left + right, h: picture.height + top + bottom };
  return {
    picture: cut(picture, all, { width: all.w, height: all.h }, "#ffffff"),
    rect: { ...r, x: r.x + left, y: r.y + top },
    paper: all,
  };
}
function reshape(r: Rect, ratio: number, picture: HTMLCanvasElement): Rect {
  const area = r.w * r.h;
  const w = Math.sqrt(area * ratio);
  const next = { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - w / ratio / 2, w, h: w / ratio };
  const biggest = largest(picture, ratio);
  return keepInside(next.w > biggest.w ? biggest : next, picture);
}
