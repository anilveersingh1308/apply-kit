"use client";

import { Check, FolderOpen, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { example } from "@/lib/example";
import { readFile } from "@/lib/files";
import { takeOver } from "@/lib/carry";
import { isImage, isPdf, isWord } from "@/lib/media/image";
import { hasContent, profileText, withoutFacts } from "@/lib/profile";
import { limits, type Kit, type KitRequest, type Profile } from "@/lib/schema";
import { deleteKit, eraseAll, save, saveKit, useReady, useSaved } from "@/lib/store";
import { JobPanel } from "./job-panel";
import { OptionsPanel } from "./options-panel";
import { Results } from "./results";
import { Panel, Spinner, toast, Toasts } from "./ui";
import { YouPanel, type About, type Mode } from "./you-panel";

type Step = "wait" | "run" | "done" | "fail";
type Steps = { read: Step; tailor: Step; write: Step };

const showDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const localDay = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const noErrors = { you: "", job: "", run: "" };

export function Workbench() {
  const saved = useSaved();
  const ready = useReady();
  const [mode, setMode] = useState<Mode>("resume");
  const [pasted, setPasted] = useState("");
  const [about, setAbout] = useState<About>({ name: "", email: "", phone: "", text: "" });
  const [note, setNote] = useState("");
  const [job, setJob] = useState("");
  const [role, setRole] = useState("");
  const [reading, setReading] = useState(false);
  const [errors, setErrors] = useState(noErrors);
  const [steps, setSteps] = useState<Steps | null>(null);
  const [openId, setOpenId] = useState("");
  const [list, setList] = useState(false);
  const [erasing, setErasing] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const kit = saved.kits.find((k) => k.id === openId);

  useEffect(() => () => stop.current?.abort(), []);
  const goTop = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));

  const keep = (profile: Profile, from: string) => {
    if (!save({ profile, profileFrom: from, off: [] }))
      toast("Your browser couldn't save this. It will be gone when you close the page.", true);
  };

  async function readDetails(text: string, signal?: AbortSignal): Promise<Profile> {
    const { profile, engine } = await api.read(text, signal);
    if (!hasContent(profile))
      throw new ApiError("We couldn't find any details in that text. Add your work, education or skills.");
    if (engine === "basic")
      toast("The AI reader was busy, so this was read in a simpler way. Check your details before sending.", true);
    return profile;
  }

  async function onFile(file: File) {
    setReading(true);
    setErrors((e) => ({ ...e, you: "" }));
    try {
      const text = await readFile(file);
      // If the next step fails, the text is still there to try again with.
      setPasted(text);
      keep(await readDetails(text), file.name);
      setPasted("");
    } catch (e) {
      setErrors((x) => ({ ...x, you: e instanceof Error ? e.message : "That file couldn't be read." }));
    } finally {
      setReading(false);
    }
  }

  // A resume dropped on the home page arrives here ready to be read.
  useEffect(() => {
    const [brought] = takeOver((f) => isPdf(f) || isWord(f) || isImage(f));

    if (brought) onFile(brought);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ownText = () => {
    if (mode === "resume") return pasted.trim();
    if (!about.text.trim()) return "";
    return [about.name, about.phone, about.email, about.text]
      .filter((x) => x.trim())
      .join("\n")
      .slice(0, limits.resumeText);
  };

  function findErrors(text: string) {
    let you = "";
    if (saved.profile) {
      if (!hasContent(withoutFacts({ ...saved.profile, name: "" }, new Set(saved.off))))
        you = "Everything is unticked. Choose at least one part to use.";
    } else if (text.length < 20)
      you =
        mode === "resume"
          ? "Add your resume, or paste its text."
          : "Write a few facts about yourself, such as work, education or skills.";
    const noJob = job.trim().length >= 3 ? "" : "Paste the job post, or write the job and company.";
    return { you, job: noJob, run: "" };
  }

  async function create() {
    const text = ownText();
    const found = findErrors(text);
    setErrors(found);
    if (found.you || found.job) {
      const yours = saved.profile ? "you-title" : mode === "resume" ? "pasted" : "about";
      const el = document.getElementById(found.you ? yours : "job");
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
      return;
    }
    const control = new AbortController();
    const { signal } = control;
    stop.current = control;
    setSteps({ read: saved.profile ? "done" : "run", tailor: "wait", write: "wait" });
    const mark = (k: keyof Steps, v: Step) => setSteps((s) => s && { ...s, [k]: v });
    const track = async <T,>(k: keyof Steps, work: Promise<T>) => {
      try {
        const value = await work;
        mark(k, "done");
        return value;
      } catch (e) {
        mark(k, "fail");
        throw e;
      }
    };
    try {
      let profile = saved.profile;
      if (!profile) {
        profile = await readDetails(text, signal);
        // What was typed into a field always wins over what was read from the notes.
        if (mode === "none")
          profile = {
            ...profile,
            name: about.name.trim() || profile.name,
            phone: about.phone.trim() || profile.phone,
            email: about.email.trim() || profile.email,
          };
        keep(profile, mode === "none" ? "your notes" : "pasted text");
      }
      const request: KitRequest = {
        profile: withoutFacts(profile, new Set(saved.profile ? saved.off : [])),
        job: job.trim(),
        role: role.trim(),
        note: note.trim(),
        options: saved.options,
        today: localDay(),
      };
      const wantsMessages = saved.options.docs.length > 0;
      setSteps({ read: "done", tailor: "run", write: wantsMessages ? "run" : "done" });
      const [t, w] = await Promise.allSettled([
        track("tailor", api.tailor(request, signal)),
        wantsMessages
          ? track("write", api.write(request, signal))
          : Promise.resolve({ messages: [], basic: [], reviewed: true }),
      ]);
      if (signal.aborted) return;
      if (t.status === "rejected") throw t.reason;
      const written = w.status === "fulfilled" ? w.value : null;
      const made: Kit = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        engine: t.value.engine === "ai" && !written?.basic.length ? "ai" : "basic",
        reviewed: t.value.reviewed && (written?.reviewed ?? true),
        language: t.value.language,
        job: t.value.job,
        jobText: request.job,
        note: request.note,
        match: t.value.match,
        resume: t.value.resume,
        drafted: t.value.resume ? profileText(t.value.resume.profile) : "",
        leftOut: t.value.leftOut,
        suggestedSkills: t.value.suggestedSkills,
        source: request.profile,
        messages: written?.messages ?? [],
      };
      if (!saveKit(made)) toast("Your browser couldn't save this. Download it before you close the page.", true);
      if (!written) toast("The resume is ready, but the messages didn't finish. Create them again in a minute.", true);
      setOpenId(made.id);
      goTop();
    } catch (e) {
      if (!signal.aborted)
        setErrors({
          ...noErrors,
          run: e instanceof Error ? e.message : "Something went wrong. Your details are still here. Try again.",
        });
    } finally {
      setSteps(null);
    }
  }

  const tryExample = () => {
    if (saved.profile && !window.confirm("The example replaces your saved resume details. Continue?")) return;
    save({ profile: null, profileFrom: "", off: [] });
    setMode("resume");
    setPasted(example.about);
    setJob(example.job);
    setNote(example.note);
    setRole("");
    setErrors(noErrors);
  };

  /** An error disappears as soon as the person starts to correct it. */
  const fixing =
    <T,>(field: "you" | "job", set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setErrors((e) => (e[field] ? { ...e, [field]: "" } : e));
    };

  const locked = !ready || Boolean(steps);

  return (
    <div ref={top} className="scroll-mt-20">
      {kit ? (
        <Results
          key={kit.id}
          kit={kit}
          onNew={() => {
            setOpenId("");
            setJob("");
            setRole("");
            goTop();
          }}
          onBack={() => {
            setOpenId("");
            goTop();
          }}
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn btn-quiet -ml-2.5" onClick={tryExample} disabled={locked}>
              <Sparkles size={18} aria-hidden /> Fill in an example
            </button>
            {saved.kits.length ? (
              <button type="button" className="btn" onClick={() => setList(true)}>
                <FolderOpen size={18} aria-hidden /> Saved applications ({saved.kits.length})
              </button>
            ) : null}
          </div>
          <fieldset disabled={locked} className="grid min-w-0 gap-4 lg:grid-cols-2">
            <legend className="sr-only">Your details and the job</legend>
            <YouPanel
              {...{ saved, mode, pasted, about, note, setNote, reading, onFile }}
              setMode={fixing("you", setMode)}
              setPasted={fixing("you", setPasted)}
              setAbout={fixing("you", setAbout)}
              error={errors.you}
            />
            <JobPanel {...{ job, role, setRole }} setJob={fixing("job", setJob)} error={errors.job} />
          </fieldset>
          <div className="card mt-4 flex flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-center">
            {steps ? <Progress steps={steps} /> : <OptionsPanel options={saved.options} />}
            {steps ? (
              <button type="button" className="btn min-h-13" onClick={() => stop.current?.abort()}>
                Stop
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-main min-h-13 px-7 text-lg"
                onClick={create}
                disabled={!ready || reading}
              >
                Create my application
              </button>
            )}
          </div>
          {errors.run ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-danger bg-surface p-4 font-medium text-danger"
            >
              <TriangleAlert size={20} className="mt-0.5 shrink-0" aria-hidden /> {errors.run}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted">
            <p>Your details are saved only in this browser. Their text is sent to an AI service to write for you.</p>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center font-semibold text-accent-dark underline"
            >
              How your data is used
            </Link>
            {saved.profile || saved.kits.length ? (
              <button
                type="button"
                className="min-h-11 font-semibold text-accent-dark underline"
                onClick={() => setErasing(true)}
              >
                Delete everything saved here
              </button>
            ) : null}
          </div>
        </>
      )}

      <Panel open={list} title="Saved applications" onClose={() => setList(false)}>
        {saved.kits.length ? (
          <ul className="grid gap-2">
            {saved.kits.map((k) => (
              <li key={k.id} className="flex items-center gap-2 rounded-xl border border-line p-2 pl-4">
                <button
                  type="button"
                  className="min-h-12 min-w-0 flex-1 text-left"
                  onClick={() => {
                    setOpenId(k.id);
                    setList(false);
                    goTop();
                  }}
                >
                  <span className="block font-semibold wrap-anywhere">{k.job.title || "Application"}</span>
                  <span className="block text-sm text-muted wrap-anywhere">
                    {[k.job.company, showDate(k.createdAt)].filter(Boolean).join(" · ")}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-quiet shrink-0"
                  aria-label={`Delete ${k.job.title || "application"}`}
                  onClick={() => {
                    const name = k.job.title || "this job";
                    if (window.confirm(`Delete the application for ${name}? This can't be undone.`)) deleteKit(k.id);
                  }}
                >
                  <Trash2 size={18} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Nothing is saved yet. Applications you create appear here.</p>
        )}
      </Panel>

      <Panel
        open={erasing}
        title="Delete everything?"
        onClose={() => setErasing(false)}
        footer={
          <div className="flex gap-2">
            <button type="button" className="btn flex-1" onClick={() => setErasing(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="btn flex-1 border-danger! bg-danger! text-white"
              onClick={() => {
                eraseAll();
                setErasing(false);
                toast("Everything was deleted from this browser.");
              }}
            >
              Delete all
            </button>
          </div>
        }
      >
        <p>This removes your saved details and all applications from this browser. It can&apos;t be undone.</p>
      </Panel>
      <Toasts />
    </div>
  );
}

const stepLook: Record<Step, string> = {
  wait: "bg-soft text-muted",
  run: "bg-soft text-accent",
  done: "bg-success text-white",
  fail: "bg-danger text-white",
};
const stepWord: Record<Step, string> = { wait: "waiting", run: "in progress", done: "finished", fail: "failed" };

function Progress({ steps }: { steps: Steps }) {
  const rows: [string, Step][] = [
    ["Reading your details", steps.read],
    ["Matching your resume to the job", steps.tailor],
    ["Writing and checking your messages", steps.write],
  ];
  return (
    <div className="flex-1">
      <ol role="status" className="grid gap-2 sm:grid-cols-3">
        {rows.map(([name, s]) => (
          <li
            key={name}
            className={`flex items-center gap-2.5 text-sm font-semibold ${s === "wait" ? "text-muted" : ""}`}
          >
            <span className={`grid size-7 shrink-0 place-items-center rounded-full ${stepLook[s]}`}>
              {s === "run" ? <Spinner size={16} /> : null}
              {s === "done" ? <Check size={16} strokeWidth={3} aria-hidden /> : null}
              {s === "fail" ? <TriangleAlert size={15} aria-hidden /> : null}
            </span>
            {name}
            <span className="sr-only">{stepWord[s]}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-muted">
        Each document is checked against your details, so this can take a minute.
      </p>
    </div>
  );
}
