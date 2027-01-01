"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { documents, languages, lengths, tones } from "@/lib/options";
import type { Options } from "@/lib/schema";
import { save } from "@/lib/store";
import { CheckRow, Panel, Picker, Segmented } from "./ui";

export function OptionsPanel({ options }: { options: Options }) {
  const [open, setOpen] = useState(false);
  const set = (change: Partial<Options>) => save({ options: { ...options, ...change } });
  const tone = tones.find((t) => t.id === options.tone)?.name;
  const names = ["Resume", ...documents.filter((d) => options.docs.includes(d.id)).map((d) => d.name)];
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 basis-72 text-sm">
          <span className="font-semibold">You&apos;ll get: </span>
          {names.join(", ")}.{" "}
          <span className="text-muted">
            Tone: {tone?.toLowerCase()}. Language: {options.language.replace(/^S/, "s")}.
          </span>
        </p>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          <SlidersHorizontal size={18} aria-hidden /> Change
        </button>
      </div>
      <Panel
        open={open}
        title="What do you want?"
        onClose={() => setOpen(false)}
        footer={
          <button type="button" className="btn btn-main w-full" onClick={() => setOpen(false)}>
            Done
          </button>
        }
      >
        <div className="grid gap-5">
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">Documents</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <CheckRow title="Tailored resume" hint="Always included" checked disabled />
              {documents.map((d) => (
                <CheckRow
                  key={d.id}
                  title={d.name}
                  hint={d.hint}
                  checked={options.docs.includes(d.id)}
                  onChange={(on) =>
                    set({
                      docs: documents.map((x) => x.id).filter((x) => (x === d.id ? on : options.docs.includes(x))),
                    })
                  }
                />
              ))}
            </div>
          </fieldset>
          <Segmented label="Tone" value={options.tone} options={tones} onChange={(tone) => set({ tone })} />
          <Segmented
            label="Length of letters and emails"
            value={options.length}
            options={lengths}
            onChange={(length) => set({ length })}
          />
          <Segmented
            label="Resume length"
            value={options.pages}
            options={[
              { id: "one", name: "One page" },
              { id: "full", name: "As long as needed" },
            ]}
            onChange={(pages) => set({ pages })}
          />
          <Picker
            label="Language"
            value={options.language}
            options={languages}
            onChange={(language) => set({ language: language.slice(0, 40) })}
          />
        </div>
      </Panel>
    </>
  );
}
