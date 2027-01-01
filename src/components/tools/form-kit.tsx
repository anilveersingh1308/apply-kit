"use client";

import {
  Archive,
  CircleAlert,
  CircleCheck,
  Download,
  ExternalLink,
  Pencil,
  Trash2,
  TriangleAlert,
  Wand,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { forgetFiles, keep, keepable, useKept, type Keepable } from "@/lib/carry";
import { specText, type FileSpec, type Form } from "@/lib/forms/forms";
import { autoFit } from "@/lib/media/auto";
import { showSize } from "@/lib/media/bytes";
import { isImage } from "@/lib/media/image";
import { download } from "@/lib/send";
import { FileDrop } from "../file-drop";
import { ErrorText, Panel, Spinner, toast, Toasts } from "../ui";
import { NextSteps } from "./next-steps";
import { zipFiles } from "./zip";

const ImageStudio = dynamic(() => import("./image-studio").then((m) => m.ImageStudio), { ssr: false });
const DrawPad = dynamic(() => import("./draw-pad").then((m) => m.DrawPad), { ssr: false });

type Slot = { source: File[]; file: File | null; url: string; size: string; note: string; error: string; busy: string };
const empty: Slot = { source: [], file: null, url: "", size: "", note: "", error: "", busy: "" };
const asKeepable = (s: FileSpec): Keepable | null =>
  s.id === s.kind && (keepable as readonly string[]).includes(s.kind) ? (s.kind as Keepable) : null;

/** Every file of one form. Each is made as soon as it is added, checked against the rule, and can be adjusted. */
export function FormKit({ form }: { form: Form }) {
  const kept = useKept();
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [editing, setEditing] = useState<FileSpec | null>(null);
  const [drawing, setDrawing] = useState<FileSpec | null>(null);
  const [remember, setRemember] = useState(false);
  const [zipping, setZipping] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const set = (id: string, part: Partial<Slot>) => setSlots((s) => ({ ...s, [id]: { ...(s[id] ?? empty), ...part } }));
  const show = (file: File) => {
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    return url;
  };

  const fill = async (spec: FileSpec, source: File[], save = remember) => {
    set(spec.id, { ...empty, source, busy: "Making it fit…" });
    try {
      const { file, made, note } = await autoFit(source, spec, (busy) => set(spec.id, { busy }));
      set(spec.id, {
        file,
        note,
        busy: "",
        url: isImage(file) ? show(file) : "",
        size: made ? `${made.width} × ${made.height} px, ${showSize(file.size)}` : showSize(file.size),
      });
      const kind = asKeepable(spec);
      if (save && kind) await keep(kind, source[0]);
    } catch (e) {
      set(spec.id, { busy: "", error: e instanceof Error ? e.message : "That file didn't work." });
    }
  };
  const fillable = form.files.filter((s) => {
    const kind = asKeepable(s);
    return kind && kept[kind] && !slots[s.id]?.file && !(form.id === "upsc" && s.id === "signature");
  });
  const fillKept = async () => {
    for (const s of fillable) {
      const file = kept[asKeepable(s) as Keepable];
      if (file) await fill(s, [file], false);
    }
  };

  const needed = form.files.filter((f) => !f.optional);
  const ready = form.files.filter((f) => slots[f.id]?.file);
  const missing = needed.filter((f) => !slots[f.id]?.file);
  const all = async () => {
    setZipping(true);
    try {
      const files = Object.fromEntries(ready.map((f) => [slots[f.id].file!.name, slots[f.id].file as Blob]));
      download(await zipFiles(files), `${form.id}-files.zip`);
      toast("Saved to your downloads. Unzip it, then upload each file.");
    } finally {
      setZipping(false);
    }
  };

  return (
    <div>
      {form.first || form.noEdits ? (
        <div className="mb-4 grid gap-2 rounded-xl bg-soft p-4 text-sm">
          {form.first ? <p>{form.first}</p> : null}
          {form.noEdits ? <p>{form.noEdits}</p> : null}
        </div>
      ) : null}
      {!form.sure ? (
        <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#e3c678] bg-warn-soft p-4 text-sm font-medium text-warn">
          <TriangleAlert size={19} className="mt-px shrink-0" aria-hidden />
          We couldn&apos;t read these sizes in the official notice. They come from other websites. Compare them with the
          form before you upload.
        </p>
      ) : null}
      {fillable.length ? (
        <button type="button" className="btn btn-main mb-4 min-h-13 w-full sm:w-auto" onClick={fillKept}>
          <Wand size={19} aria-hidden /> Fill in my saved {fillable.map((f) => f.name.toLowerCase()).join(" and ")}
        </button>
      ) : null}

      <ol className="grid gap-4 lg:grid-cols-2">
        {form.files.map((spec, i) => {
          const s = slots[spec.id] ?? empty;
          const many = spec.kind === "pdf";
          return (
            <li key={spec.id} className="card min-w-0 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold">
                    {i + 1}. {spec.name}{" "}
                    {spec.optional ? <span className="font-sans text-sm font-normal text-muted">if needed</span> : null}
                  </h3>
                  <p className="text-sm font-semibold text-muted">{specText(spec)}</p>
                </div>
                {s.file ? <CircleCheck size={24} className="shrink-0 text-success" aria-label="Ready" /> : null}
              </div>
              <ul className="mt-2 list-disc pl-5 text-sm text-muted">
                {spec.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {s.file ? (
                <div className="mt-3 flex items-center gap-4 rounded-xl bg-bg p-3">
                  {s.url ? (
                    <img
                      src={s.url}
                      alt={`Finished ${spec.name.toLowerCase()}`}
                      className="max-h-28 max-w-32 border border-line bg-white object-contain"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold wrap-anywhere">
                      {s.file.name} <span className="block font-normal text-muted">{s.size}, meets the rule</span>
                    </p>
                    {s.note ? (
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-warn">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {s.note}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => s.file && download(s.file, s.file.name)}
                        aria-label={`Download ${spec.name.toLowerCase()}`}
                      >
                        <Download size={17} aria-hidden />
                      </button>
                      {many ? null : (
                        <button type="button" className="btn" onClick={() => setEditing(spec)}>
                          <Pencil size={17} aria-hidden /> Adjust
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-quiet"
                        aria-label={`Remove ${spec.name.toLowerCase()}`}
                        onClick={() => set(spec.id, empty)}
                      >
                        <Trash2 size={17} aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <FileDrop
                    compact
                    title={
                      many ? "Add PDFs or pictures" : spec.kind === "photo" ? "Add your photo" : "Add a photo or scan"
                    }
                    hint={many ? "Several are joined into one PDF" : "It is cropped and sized for you"}
                    accept={many ? "application/pdf,.pdf,image/*,.heic,.heif" : "image/*,.heic,.heif"}
                    multiple={many}
                    busy={Boolean(s.busy)}
                    busyText={s.busy}
                    onFiles={(f) => fill(spec, f)}
                  />
                  {spec.kind === "signature" && form.id !== "gate" ? (
                    <button type="button" className="btn btn-quiet mt-1" onClick={() => setDrawing(spec)}>
                      <Pencil size={17} aria-hidden /> Sign on the screen
                    </button>
                  ) : null}
                  {s.error ? (
                    <>
                      <ErrorText>{s.error}</ErrorText>
                      {!many && s.source[0] ? (
                        <button type="button" className="btn mt-2" onClick={() => setEditing(spec)}>
                          <Pencil size={17} aria-hidden /> Fix it by hand
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="card mt-4 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="min-w-0 flex-1">
          <p role="status" className="font-semibold">
            {ready.length} of {form.files.length} ready.{" "}
            <span className="font-normal text-muted">
              {missing.length
                ? `Still needed: ${missing.map((m) => m.name.toLowerCase()).join(", ")}.`
                : "You have everything the form needs."}
            </span>
          </p>
          <label className="mt-1 flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-accent"
              checked={remember}
              onChange={async (e) => {
                setRemember(e.target.checked);
                if (!e.target.checked) return;
                for (const f of form.files) {
                  const kind = asKeepable(f);
                  if (kind && slots[f.id]?.source[0]) await keep(kind, slots[f.id].source[0]);
                }
                toast("Your photo and signature will be kept on this device only.");
              }}
            />
            Keep my photo and signature on this device for the next form
          </label>
          {Object.keys(kept).length ? (
            <button
              type="button"
              className="min-h-11 text-sm font-semibold text-accent-dark underline"
              onClick={async () => {
                await forgetFiles();
                setRemember(false);
                toast("Your saved photo and signature were deleted.");
              }}
            >
              Delete my saved photo and signature
            </button>
          ) : null}
        </div>
        <button type="button" className="btn btn-main min-h-13 px-6" disabled={!ready.length || zipping} onClick={all}>
          {zipping ? <Spinner /> : <Archive size={19} aria-hidden />} Download{" "}
          {ready.length > 1 ? `all ${ready.length} files` : "the file"}
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">
        Rules used: {form.cycle}.{" "}
        {form.source ? (
          <a
            href={form.source}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-6 items-center gap-1 font-semibold text-accent-dark underline"
          >
            Official page <ExternalLink size={14} aria-hidden />
          </a>
        ) : null}{" "}
        Rules change. The notice for your own exam always comes first. ApplyKit is not connected with any of these
        offices.
      </p>
      {ready.length ? (
        <NextSteps
          after={form.files.some((f) => f.kind === "photo") ? "passport-photo" : "compress-pdf"}
          file={ready.map((r) => slots[r.id].file).find((f) => f && isImage(f)) ?? null}
        />
      ) : null}

      <Panel
        wide
        open={Boolean(editing)}
        title={editing ? `Adjust: ${editing.name}` : ""}
        onClose={() => setEditing(null)}
      >
        {editing && slots[editing.id]?.source[0] ? (
          <ImageStudio
            file={slots[editing.id].source[0]}
            kind={editing.kind}
            spec={editing}
            noEdits={form.noEdits}
            start={editing.kind === "photo" ? "photo" : "crop"}
            use={{
              name: "Use this",
              go: (file, made) => {
                set(editing.id, {
                  file,
                  url: show(file),
                  size: `${made.width} × ${made.height} px, ${showSize(file.size)}`,
                  note: made.lowQuality ? "The limit is tight, so check that it is clear." : "",
                  error: "",
                });
                setEditing(null);
              },
            }}
          />
        ) : null}
      </Panel>
      <Panel open={Boolean(drawing)} title="Sign on the screen" onClose={() => setDrawing(null)}>
        <DrawPad
          onDone={(f) => {
            if (drawing) fill(drawing, [f]);
            setDrawing(null);
          }}
        />
      </Panel>
      <Toasts />
    </div>
  );
}
