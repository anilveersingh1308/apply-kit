"use client";

import { Download, FileType2, PenLine, Printer, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { canDraw, fileName, styles, type Look } from "@/lib/render/look";
import { normal, type Fit } from "@/lib/render/fit";
import { resumeText } from "@/lib/resume";
import type { Kit, Resume } from "@/lib/schema";
import { download } from "@/lib/send";
import { save } from "@/lib/store";
import { ResumeSheet } from "./resume-sheet";
import { Segmented, Spinner, toast, useBusy } from "./ui";

export const resumeFile = (kit: Kit) => fileName(kit.source.name, kit.job.title, "Resume");
const papers = [
  { id: "A4", name: "A4" },
  { id: "LETTER", name: "US Letter" },
] as const;

type Props = {
  kit: Kit;
  resume: Resume;
  look: Look;
  change: (fn: (k: Kit) => Kit, tag?: string) => void;
  /** Passes the finished PDF on to the suggestions below. */
  onPdf: (f: File | null) => void;
};

export function ResumeView({ kit, resume, look, change, onPdf }: Props) {
  const [editing, setEditing] = useState(false);
  const [made, setMade] = useState<{ for: string; pages: number; fit: Fit; full: boolean } | null>(null);
  const [busy, run] = useBusy();
  const direct = canDraw(resumeText(resume));
  const version = JSON.stringify([resume, look]);
  const name = resumeFile(kit);

  useEffect(() => {
    if (!direct) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const [r, l] = JSON.parse(version) as [Resume, Look];
        const { resumePdf } = await import("@/lib/render/pdf");
        const { blob, pages, fit, full } = await resumePdf(r, l);
        if (!live) return;
        setMade({ for: version, pages, fit, full });
        onPdf(new File([blob], `${name}.pdf`, { type: "application/pdf" }));
      } catch {
        if (live) setMade({ for: version, pages: 0, fit: normal, full: false });
      }
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [direct, version, name, onPdf]);

  const edit = (fn: (current: Kit) => Kit, tag = "") => change(fn, tag);
  const pdfFile = async () => {
    const { resumePdf } = await import("@/lib/render/pdf");
    return new File([(await resumePdf(resume, look)).blob], `${resumeFile(kit)}.pdf`, { type: "application/pdf" });
  };
  const savePdf = () => {
    if (!direct) return window.print();
    run("pdf", async () => {
      const f = await pdfFile();
      download(f, f.name);
      toast("Saved to your downloads.");
    });
  };
  const saveWord = () =>
    run("word", async () => {
      const fit =
        made?.for === version
          ? made.fit
          : (await (await import("@/lib/render/pdf")).resumePdf(resume, look)).fit;
      const { resumeDocx } = await import("@/lib/render/docx");
      download(await resumeDocx(resume, look, fit), `${resumeFile(kit)}.docx`);
      toast("Saved to your downloads.");
    });
  const share = () =>
    run("share", async () => {
      const files = [await pdfFile()];
      if (!navigator.canShare?.({ files }))
        return toast("This browser can't share files. Download the PDF and attach it.", true);
      await navigator.share({ files, title: files[0].name }).catch((e: Error) => {
        if (e.name !== "AbortError") throw e;
      });
    });
  const canShare = direct && typeof navigator !== "undefined" && "share" in navigator;

  let length = "Checking the length…";
  if (!direct) length = "In the window that opens, choose “Save as PDF”.";
  else if (made?.for === version && made.pages === 1) length = "Fits on one page.";
  else if (made?.for === version && made.pages > 1) length = `${made.pages} pages. Remove a few lines to shorten it.`;
  else if (made?.for === version) length = "The length couldn't be checked.";

  return (
    <div>
      <div className="mb-4 grid gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-main" onClick={savePdf} disabled={Boolean(busy)}>
            {busy === "pdf" ? (
              <Spinner />
            ) : direct ? (
              <Download size={18} aria-hidden />
            ) : (
              <Printer size={18} aria-hidden />
            )}
            {direct ? "Download PDF" : "Save as PDF"}
          </button>
          <button type="button" className="btn" onClick={saveWord} disabled={Boolean(busy)}>
            {busy === "word" ? <Spinner /> : <FileType2 size={18} aria-hidden />} Word file
          </button>
          {canShare ? (
            <button type="button" className="btn" onClick={share} disabled={Boolean(busy)}>
              {busy === "share" ? <Spinner /> : <Share2 size={18} aria-hidden />} Share
            </button>
          ) : null}
          <button type="button" className="btn" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            <PenLine size={18} aria-hidden /> {editing ? "Finish editing" : "Edit text"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="w-full sm:w-72">
            <Segmented
              label="Resume style"
              hideLabel
              value={look.style}
              options={styles}
              onChange={(style) => save({ look: { ...look, style } })}
            />
          </div>
          <div className="w-full sm:w-56">
            <Segmented
              label="Paper size"
              hideLabel
              value={look.paper}
              options={papers}
              onChange={(paper) => save({ look: { ...look, paper } })}
            />
          </div>
          <p className="text-sm text-muted" role="status">
            {made?.for === version && made.pages > 1 && !made.full
              ? `${length} The final page may have some open space.`
              : length}
          </p>
        </div>
        {editing ? (
          <p className="text-sm font-semibold">Click any outlined text to change it. Clear a line to remove it.</p>
        ) : null}
      </div>
      <ResumeSheet
        resume={resume}
        look={look}
        fit={made?.for === version ? made.fit : normal}
        editing={editing}
        change={edit}
      />
    </div>
  );
}
