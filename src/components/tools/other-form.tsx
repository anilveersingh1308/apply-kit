"use client";

import { Plus, Trash2, WandSparkles } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { FormKit } from "./form-kit";
import { NumberField, TextField } from "./image-studio";
import { ErrorText, Segmented, Spinner, useBusy } from "../ui";
import type { FileSpec, Form } from "@/lib/forms/forms";

type Row = {
  name: string;
  kind: FileSpec["kind"];
  unit: "px" | "cm";
  w: string;
  h: string;
  min: string;
  max: string;
  tip: string;
};
const blank: Row = { name: "Photo", kind: "photo", unit: "cm", w: "3.5", h: "4.5", min: "20", max: "50", tip: "" };
const kinds = [
  { id: "photo", name: "Photo" },
  { id: "signature", name: "Signature" },
  { id: "image", name: "Picture" },
  { id: "pdf", name: "PDF" },
] as const;

/** For every form that isn't in our list: paste its instructions, or type the sizes. */
export function OtherForm() {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [busy, run] = useBusy();

  const read = () =>
    run("read", async () => {
      setError("");
      try {
        const { files } = await api.rules(text);
        setRows(
          files.map((f) => ({
            name: f.name,
            kind: f.kind === "thumb" || f.kind === "declaration" ? "image" : f.kind,
            unit: f.unit === "px" ? "px" : "cm",
            w: f.width ? String(f.unit === "mm" ? f.width / 10 : f.unit === "in" ? f.width * 2.54 : f.width) : "",
            h: f.height ? String(f.unit === "mm" ? f.height / 10 : f.unit === "in" ? f.height * 2.54 : f.height) : "",
            min: f.minKB ? String(f.minKB) : "",
            max: f.maxKB ? String(f.maxKB) : "",
            tip: f.tip,
          })),
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "The instructions couldn't be read. Type the sizes instead.");
      }
    });
  const edit = (i: number, part: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...part } : r)));

  const start = () => {
    const n = (s: string) => Number(s.replace(",", ".")) || undefined;
    const bad = rows.find((r) => n(r.min) && n(r.max) && Number(r.min) >= Number(r.max));
    if (bad) return setError(`${bad.name}: the smallest KB must be lower than the largest KB.`);
    setError("");
    const files = rows.map((r, i): FileSpec => {
      const [w, h] = [n(r.w), n(r.h)];
      const sized = r.kind !== "pdf" && w && h;
      return {
        id: `${i + 1}-${
          r.name
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 30) || "file"
        }`,
        name: r.name || `File ${i + 1}`,
        kind: r.kind,
        px: sized && r.unit === "px" ? [Math.round(w), Math.round(h)] : undefined,
        mm: sized && r.unit === "cm" ? [w * 10, h * 10] : undefined,
        dpi: 200,
        minKB: n(r.min),
        maxKB: n(r.max),
        tips: r.tip ? [r.tip] : [],
      };
    });
    setForm({
      id: "form",
      name: "Your form",
      short: "",
      group: "Other",
      words: "",
      files,
      cycle: "the sizes you gave",
      source: "",
      sure: true,
    });
  };

  if (form)
    return (
      <div>
        <button type="button" className="btn mb-4" onClick={() => setForm(null)}>
          Change the sizes
        </button>
        <FormKit form={form} />
      </div>
    );
  return (
    <div className="grid gap-5">
      <div className="card p-4 sm:p-6">
        <label htmlFor="rules" className="text-lg font-bold">
          Paste the form&apos;s instructions
        </label>
        <p id="rules-hint" className="mt-1 mb-2 text-sm text-muted">
          Copy the part about photo, signature and documents, in any language. The sizes are read from it by an AI
          service, so paste only the rules.
        </p>
        <textarea
          id="rules"
          aria-describedby="rules-hint"
          rows={6}
          maxLength={8000}
          className="field"
          placeholder="e.g. Photograph: JPG, 3.5 cm x 4.5 cm, 20 KB to 50 KB. Signature: 140 x 60 pixels, 10 KB to 20 KB. Marksheet: PDF up to 500 KB."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-main"
            disabled={Boolean(busy) || text.trim().length < 15}
            onClick={read}
          >
            {busy ? <Spinner /> : <WandSparkles size={18} aria-hidden />} Read the sizes
          </button>
          <button
            type="button"
            className="btn"
            onClick={() =>
              setRows([
                ...rows,
                rows.length
                  ? {
                      ...blank,
                      name: "Signature",
                      kind: "signature",
                      unit: "px",
                      w: "140",
                      h: "60",
                      min: "10",
                      max: "20",
                    }
                  : blank,
              ])
            }
          >
            <Plus size={18} aria-hidden /> Type the sizes myself
          </button>
        </div>
        <ErrorText>{error}</ErrorText>
      </div>

      {rows.length ? (
        <>
          <p className="font-semibold">Compare these with the form, and correct anything that is wrong.</p>
          <ul className="grid gap-4 lg:grid-cols-2">
            {rows.map((r, i) => (
              <li key={i} className="card grid min-w-0 gap-3 p-4">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <TextField label="File" value={r.name} onChange={(name) => edit(i, { name })} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-quiet"
                    aria-label={`Remove ${r.name}`}
                    onClick={() => setRows(rows.filter((_, n) => n !== i))}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
                <Segmented
                  label="Type"
                  hideLabel
                  value={r.kind as (typeof kinds)[number]["id"]}
                  options={kinds}
                  onChange={(kind) => edit(i, { kind })}
                />
                {r.kind === "pdf" ? null : (
                  <div className="grid grid-cols-[1fr_1fr_8rem] items-end gap-2">
                    <NumberField label="Width" value={r.w} onChange={(w) => edit(i, { w })} placeholder="any" />
                    <NumberField label="Height" value={r.h} onChange={(h) => edit(i, { h })} placeholder="any" />
                    <Segmented
                      label="Unit"
                      hideLabel
                      value={r.unit}
                      options={[
                        { id: "px", name: "px" },
                        { id: "cm", name: "cm" },
                      ]}
                      onChange={(unit) => edit(i, { unit })}
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <NumberField
                    label="Smallest KB"
                    value={r.min}
                    onChange={(min) => edit(i, { min })}
                    placeholder="none"
                  />
                  <NumberField
                    label="Largest KB"
                    value={r.max}
                    onChange={(max) => edit(i, { max })}
                    placeholder="none"
                  />
                </div>
                {r.tip ? <p className="text-sm text-muted">{r.tip}</p> : null}
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-main min-h-13 justify-self-start px-7 text-lg" onClick={start}>
            Add my files
          </button>
        </>
      ) : null}
    </div>
  );
}
