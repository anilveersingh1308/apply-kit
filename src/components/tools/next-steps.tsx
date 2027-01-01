"use client";

import { ArrowRight, Lightbulb } from "lucide-react";
import { useRouter } from "next/navigation";
import { passOn } from "@/lib/carry";
import { findTool, nextSteps, type ToolId } from "@/lib/tools";

/** Shown after a result: functions people rarely look for, with the file already loaded into them. */
export function NextSteps({ after, file }: { after: ToolId | "resume"; file: File | null }) {
  const router = useRouter();
  return (
    <section aria-label="More you can do with this" className="mt-6 rounded-xl bg-soft p-4 sm:p-5 print:hidden">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Lightbulb size={20} className="text-accent" aria-hidden /> You can also
      </h2>
      <ul className="mt-3 grid gap-2 md:grid-cols-3">
        {nextSteps[after].map(([id, why]) => (
          <li key={id}>
            <button
              type="button"
              className="group flex h-full w-full items-start gap-3 rounded-xl bg-surface p-3.5 text-left hover:shadow-md"
              onClick={() => {
                if (file) passOn([file]);
                router.push(`/tools/${id}`);
              }}
            >
              <span className="min-w-0 flex-1">
                <b className="block">{findTool(id)?.name}</b>
                <span className="text-sm text-muted">{why}</span>
              </span>
              <ArrowRight
                size={18}
                className="mt-1 shrink-0 text-accent transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </button>
          </li>
        ))}
      </ul>
      {file ? (
        <p className="mt-2.5 text-sm text-muted">Your finished file goes with you. No need to add it again.</p>
      ) : null}
    </section>
  );
}
