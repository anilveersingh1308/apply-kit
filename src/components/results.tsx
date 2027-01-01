"use client";

import { ArrowLeft, CircleCheck, Download, Info, Languages, Plus, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { checkKit } from "@/lib/facts";
import { documentName } from "@/lib/options";
import { canDraw, fileName } from "@/lib/render/look";
import { normal } from "@/lib/render/fit";
import { resumeText } from "@/lib/resume";
import type { Kit, Profile } from "@/lib/schema";
import { download } from "@/lib/send";
import { editKit, save, stepKit, useHistory, useSaved } from "@/lib/store";
import { MessageView } from "./message-view";
import { NextSteps } from "./tools/next-steps";
import { ResumeView, resumeFile } from "./resume-view";
import { Spinner, toast, useBusy } from "./ui";

const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function Results({ kit, onNew, onBack }: { kit: Kit; onNew: () => void; onBack: () => void }) {
  const { look } = useSaved();
  const history = useHistory(kit.id);
  const [tab, setTab] = useState("resume");
  const [busy, run] = useBusy();
  const [pdf, setPdf] = useState<File | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const tabs = [
    { id: "resume", name: "Resume" },
    ...kit.messages.map((m) => ({ id: m.id as string, name: documentName(m.id) })),
  ];
  const checks = checkKit(kit, documentName);
  const message = kit.messages.find((m) => m.id === tab);
  const country = kit.job.countryCode.toUpperCase();
  const changeKit = (change: (current: Kit) => Kit, tag = "") => {
    if (!editKit(kit.id, change, tag)) toast("This saved application could not be found. Reopen it and try again.", true);
  };
  const changeStep = (way: "undo" | "redo") => void stepKit(kit.id, way);
  const onEditKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    if (key === "y" || e.shiftKey) changeStep("redo");
    else changeStep("undo");
  };

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    // North American employers use US Letter paper; everyone else uses A4.
    const paper = country === "US" || country === "CA" ? "LETTER" : "A4";
    if (country && paper !== look.paper) save({ look: { ...look, paper } });
    // Runs once when an application opens, so a later choice by the person is kept.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKey = (e: KeyboardEvent) => {
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    const at = tabs.findIndex((t) => t.id === tab);
    const next = tabs[(at + step + tabs.length) % tabs.length].id;
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const everything = () =>
    run("zip", async () => {
      const { zipSync, strToU8 } = await import("fflate");
      const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
      const files: Record<string, Uint8Array> = {};
      if (kit.resume) {
        let fit = normal;
        if (canDraw(resumeText(kit.resume))) {
          const made = await (await import("@/lib/render/pdf")).resumePdf(kit.resume, look);
          fit = made.fit;
          files[`${resumeFile(kit)}.pdf`] = await bytes(made.blob);
        }
        const { resumeDocx } = await import("@/lib/render/docx");
        files[`${resumeFile(kit)}.docx`] = await bytes(await resumeDocx(kit.resume, look, fit));
      }
      kit.messages.forEach((m, i) => {
        const text = `${m.subject ? `Subject: ${m.subject}\n\n` : ""}${m.body}`.replace(/\n/g, "\r\n");
        // The mark at the start makes older Windows programs show every language correctly.
        files[`${String(i + 1).padStart(2, "0")}_${fileName(documentName(m.id))}.txt`] = strToU8(`\uFEFF${text}`);
      });
      const zip = new Blob([new Uint8Array(zipSync(files, { level: 6 }))], { type: "application/zip" });
      download(zip, `${fileName(kit.source.name, kit.job.company || kit.job.title, "Application")}.zip`);
      toast("Saved to your downloads.");
    });

  const addSkill = (skill: string) => {
    changeKit((current) => {
      if (!current.resume) return current;
      const next = structuredClone(current);
      if (!next.resume) return current;
      const add = (p: Profile) =>
        p.skills[0] ? p.skills[0].items.push(skill) : p.skills.push({ group: "Skills", items: [skill] });
      add(next.resume.profile);
      add(next.source);
      next.suggestedSkills = next.suggestedSkills.filter((s) => s !== skill);
      return next;
    });
    toast(`Added “${skill}”.`);
  };
  const putBack = (kind: "projects" | "certifications", i: number) => {
    changeKit((current) => {
      if (!current.resume || !current.source[kind][i]) return current;
      const next = structuredClone(current);
      if (!next.resume) return current;
      if (kind === "projects") next.resume.profile.projects.push(next.source.projects[i]);
      else next.resume.profile.certifications.push(next.source.certifications[i]);
      next.leftOut[kind] = next.leftOut[kind].filter((x) => x !== i);
      return next;
    });
  };
  const left = (["projects", "certifications"] as const).flatMap((kind) =>
    kit.leftOut[kind].map((i) => ({ kind, i, name: kit.source[kind][i]?.name })).filter((x) => x.name),
  );

  return (
    <div onKeyDownCapture={onEditKey}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="min-w-0 flex-1 basis-72">
          <button type="button" className="btn btn-quiet -ml-2.5" onClick={onBack}>
            <ArrowLeft size={18} aria-hidden /> Back to my details
          </button>
          <h2 ref={title} tabIndex={-1} className="mt-1 text-2xl font-bold wrap-anywhere outline-none sm:text-3xl">
            {kit.job.title || "Your application"}
          </h2>
          <p className="mt-1 text-muted wrap-anywhere">
            {[kit.job.company, kit.job.location, kit.job.deadline && `Apply by ${kit.job.deadline}`]
              .filter(Boolean)
              .join(" · ") || "Ready to check and send"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => changeStep("undo")} disabled={!history.canUndo} aria-label="Undo">
            <Undo2 size={18} aria-hidden /> Undo
          </button>
          <button type="button" className="btn" onClick={() => changeStep("redo")} disabled={!history.canRedo} aria-label="Redo">
            <Redo2 size={18} aria-hidden /> Redo
          </button>
          <button type="button" className="btn" onClick={onNew}>
            <Plus size={18} aria-hidden /> New job
          </button>
          <button type="button" className="btn btn-main" onClick={everything} disabled={Boolean(busy)}>
            {busy ? <Spinner /> : <Download size={18} aria-hidden />} Download everything
          </button>
        </div>
      </div>

      {kit.engine === "basic" || !kit.reviewed ? (
        <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#e3c678] bg-warn-soft p-4 text-sm font-medium text-warn print:hidden">
          <TriangleAlert size={19} className="mt-px shrink-0" aria-hidden />
          {kit.engine === "basic"
            ? "The AI service was busy, so part of this is a simple English draft made from your own words. Your special note isn't included in that part. Create it again in a few minutes for a better version."
            : "The second check against your details didn't finish. Read every sentence carefully before you send it."}
        </p>
      ) : null}

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_19rem]">
        <div
          role="tablist"
          aria-label="Documents"
          onKeyDown={onKey}
          className="relative -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:p-0 print:hidden"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="tab-body"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={`min-h-11 shrink-0 rounded-xl px-4 text-left text-[0.9375rem] font-semibold whitespace-nowrap ${tab === t.id ? "bg-ink text-white" : "bg-surface text-ink hover:bg-soft lg:bg-transparent"}`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div id="tab-body" role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-w-0 scroll-mt-20">
          {message ? (
            <MessageView key={message.id} kit={kit} message={message} look={look} change={changeKit} />
          ) : kit.resume ? (
            <ResumeView kit={kit} resume={kit.resume} look={look} change={changeKit} onPdf={setPdf} />
          ) : null}
          {tab === "resume" ? <NextSteps after="resume" file={pdf} /> : null}
        </div>

        <aside
          aria-label="Before you send"
          className="grid min-w-0 content-start gap-4 lg:col-start-2 xl:col-start-3 print:hidden"
        >
          <section className="card p-4">
            <h3 className="flex items-center gap-2 font-bold">
              {checks.length ? (
                <TriangleAlert size={19} className="shrink-0 text-warn" aria-hidden />
              ) : (
                <CircleCheck size={19} className="shrink-0 text-success" aria-hidden />
              )}
              {checks.length
                ? `Check ${checks.length === 1 ? "this" : `these ${checks.length}`} before you send`
                : "No unknown claims found"}
            </h3>
            {checks.length ? (
              <ul className="mt-3 grid gap-3">
                {checks.slice(0, 12).map((c, i) => (
                  <li key={i} className="text-sm">
                    <button
                      type="button"
                      className="min-h-6 text-left font-semibold text-accent-dark underline wrap-anywhere"
                      onClick={() => {
                        setTab(tabs.find((t) => t.name === c.where)?.id ?? "resume");
                        document.getElementById("tab-body")?.scrollIntoView({ block: "start" });
                      }}
                    >
                      “{c.value}”
                    </button>
                    <span className="block text-muted">
                      {c.where}. {c.reason}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">
                Numbers, addresses and big claims match what you gave us. Still read everything once: it goes out in
                your name.
              </p>
            )}
          </section>
          {kit.language && !/^english/i.test(kit.language) ? (
            <section className="card flex items-start gap-2.5 p-4 text-sm">
              <Languages size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <p className="min-w-0">
                <b>Written in {kit.language}. </b>
                AI can make grammar mistakes. If you aren&apos;t fluent, ask someone who is to read it first.
              </p>
            </section>
          ) : null}
          <Points title="Why you fit" items={kit.match.strong.map((s) => [s.need, s.proof])} />
          <Points title="Be ready for these" items={kit.match.gaps.map((s) => [s.need, s.tip])} />
          {kit.suggestedSkills.length ? (
            <section className="card p-4">
              <h3 className="font-bold">Add only if true</h3>
              <p className="mt-1 text-sm text-muted">
                These would suit the job, but we couldn&apos;t find them in your details.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {kit.suggestedSkills.map((s) => (
                  <button key={s} type="button" className="btn text-left text-sm" onClick={() => addSkill(s)}>
                    <Plus size={16} className="shrink-0" aria-hidden /> {s}
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {left.length ? (
            <section className="card p-4">
              <h3 className="font-bold">Left out of this resume</h3>
              <ul className="mt-2 grid gap-1">
                {left.map((x) => (
                  <li key={`${x.kind}${x.i}`} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 wrap-anywhere">{x.name}</span>
                    <button type="button" className="btn btn-quiet shrink-0" onClick={() => putBack(x.kind, x.i)}>
                      Put back
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {kit.job.howToApply ? (
            <section className="card flex items-start gap-2.5 p-4 text-sm">
              <Info size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <p className="min-w-0 wrap-anywhere">
                <b>How to apply: </b>
                {kit.job.howToApply}
              </p>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Points({ title, items }: { title: string; items: [string, string][] }): ReactNode {
  if (!items.length) return null;
  return (
    <section className="card p-4">
      <h3 className="font-bold">{title}</h3>
      <ul className="mt-3 grid gap-3 text-sm">
        {items.map(([a, b], i) => (
          <li key={i} className="wrap-anywhere">
            <b className="block">{a}</b>
            <span className="text-muted">{b}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
