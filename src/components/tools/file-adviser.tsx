"use client";

import { ArrowRight, FileSearch } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { passOn } from "@/lib/carry";
import { inspect, type Finding } from "@/lib/inspect";
import { findTool } from "@/lib/tools";
import { FileDrop } from "../file-drop";
import { ErrorText, Spinner } from "../ui";

const pages = { apply: "Job application", forms: "Form kit" } as const;

const examples: [string, string][] = [
  ["A photo of your face", "Form photo in the exact size, white background, name and date, print sheet"],
  ["A signature on paper", "Clean ink on white at 10 to 20 KB, or placed on a PDF"],
  ["A marksheet or certificate", "PDF under 300 KB, self-attested, joined with others"],
  ["An ID card or e-Aadhaar", "Password removed, number hidden, both sides on one page"],
  ["Your resume", "A new version and an email for each job"],
];

/** Drop any file. It is looked at on the device, and the useful functions are listed with a reason. */
export function FileAdviser() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [found, setFound] = useState<Finding | null>(null);
  const [error, setError] = useState("");

  const look = async (list: File[]) => {
    setError("");
    setFound(null);
    // Several files at once nearly always means they belong in one PDF.
    if (list.length > 1) {
      passOn(list);
      router.push("/tools/merge-pdf");
      return;
    }
    setFile(list[0]);
    try {
      const answer = await inspect(list[0]);
      if (!answer.advice.length) throw new Error("We can't open that type. Try a picture, a PDF or a Word file.");
      setFound(answer);
    } catch (e) {
      setFile(null);
      setError(e instanceof Error ? e.message : "That file couldn't be opened.");
    }
  };

  return (
    <div className="card p-4 sm:p-6">
      <FileDrop
        title={file && !found ? "Looking at your file…" : "Drop any file, and see what you can do with it"}
        hint="Photo, signature, certificate, resume. It stays on your device."
        accept="image/*,.heic,.heif,application/pdf,.pdf,.docx"
        multiple
        busy={Boolean(file && !found)}
        busyText="Looking at your file…"
        onFiles={look}
      />
      <ErrorText>{error}</ErrorText>
      {file && found ? (
        <div role="status" className="mt-4">
          <p className="flex items-start gap-2.5">
            <FileSearch size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 wrap-anywhere">
              <b>{file.name}</b> <span className="text-muted">{found.facts.join(", ")}</span>
            </span>
          </p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {found.advice.map((a) => (
              <li key={a.to}>
                <button
                  type="button"
                  className="group flex min-h-14 w-full items-center gap-3 py-2.5 text-left"
                  onClick={() => {
                    passOn([file]);
                    router.push(a.to === "apply" || a.to === "forms" ? `/${a.to}` : `/tools/${a.to}`);
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <b className="block group-hover:text-accent-dark">
                      {a.to === "apply" || a.to === "forms" ? pages[a.to] : findTool(a.to)?.name}
                    </b>
                    <span className="text-sm text-muted">{a.why}</span>
                  </span>
                  <ArrowRight
                    size={18}
                    className="shrink-0 text-accent transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {!file ? (
        <dl className="mt-5 divide-y divide-line border-t border-line">
          {examples.map(([what, can]) => (
            <div key={what} className="grid gap-x-4 py-2.5 sm:grid-cols-[13rem_1fr]">
              <dt className="font-semibold">{what}</dt>
              <dd className="text-muted">{can}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {file && !found ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Spinner size={16} /> The first photo takes a few seconds, while the face finder loads.
        </p>
      ) : null}
    </div>
  );
}
