"use client";

import { FileText, ListChecks, Trash2, UserRoundPen } from "lucide-react";
import { useState } from "react";
import { acceptedFiles } from "@/lib/files";
import { facts } from "@/lib/profile";
import { limits, type Profile } from "@/lib/schema";
import { save, type Saved } from "@/lib/store";
import { FileDrop } from "./file-drop";
import { CheckRow, ErrorText, Panel, Segmented } from "./ui";

export type About = { name: string; email: string; phone: string; text: string };
export type Mode = "resume" | "none";

const prompts = [
  "Work I have done",
  "My education",
  "My skills",
  "Projects or achievements",
  "Courses and certificates",
  "Languages I speak",
];

const contactFields = [
  ["name", "Name", "text"],
  ["phone", "Phone", "tel"],
  ["email", "Email", "email"],
  ["location", "City", "text"],
] as const;

type Props = {
  saved: Saved;
  mode: Mode;
  setMode: (m: Mode) => void;
  pasted: string;
  setPasted: (s: string) => void;
  about: About;
  setAbout: (a: About) => void;
  note: string;
  setNote: (s: string) => void;
  reading: boolean;
  onFile: (f: File) => void;
  error: string;
};

export function YouPanel(props: Props) {
  const { saved, mode, setMode, pasted, setPasted, about, setAbout, note, setNote, reading, onFile, error } = props;
  const [choosing, setChoosing] = useState(false);
  const [editing, setEditing] = useState(false);
  const p = saved.profile;
  const off = new Set(saved.off);
  const all = p ? facts(p) : [];
  const used = all.filter((f) => !off.has(f.id)).length;
  const toggle = (id: string, on: boolean) =>
    save({ off: on ? saved.off.filter((x) => x !== id) : [...saved.off, id] });
  const setContact = (change: Partial<Profile>) => p && save({ profile: { ...p, ...change } });

  return (
    <section aria-labelledby="you-title" className="card flex min-w-0 flex-col gap-4 p-4 sm:p-6">
      <h2 id="you-title" tabIndex={-1} className="text-xl font-bold outline-none">
        About you
      </h2>

      {p ? (
        <div className="rounded-xl border border-line bg-bg p-4">
          <div className="flex items-start gap-3">
            <FileText size={22} className="mt-0.5 shrink-0 text-accent" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-semibold wrap-anywhere">{p.name || "Your details"}</p>
              <p className="text-sm text-muted wrap-anywhere">
                {saved.profileFrom ? `From ${saved.profileFrom}. ` : ""}
                {used === all.length ? `Using all ${all.length} parts.` : `Using ${used} of ${all.length} parts.`}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => setChoosing(true)}>
              <ListChecks size={18} aria-hidden /> Choose what to use
            </button>
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              <UserRoundPen size={18} aria-hidden /> Contact details
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => save({ profile: null, profileFrom: "", off: [] })}
            >
              <Trash2 size={18} aria-hidden /> Use a different resume
            </button>
          </div>
        </div>
      ) : (
        <Segmented
          label="Do you have a resume?"
          hideLabel
          value={mode}
          onChange={setMode}
          options={[
            { id: "resume", name: "I have a resume" },
            { id: "none", name: "I don't have one" },
          ]}
        />
      )}

      {!p && mode === "resume" ? (
        <>
          <FileDrop
            title="Add your resume"
            hint="PDF, Word, text or a photo, up to 12 MB"
            accept={acceptedFiles}
            busy={reading}
            busyText="Reading your resume…"
            onFile={onFile}
          />
          <div>
            <label htmlFor="pasted" className="mb-1.5 block text-sm font-semibold">
              Or paste it here
            </label>
            <textarea
              id="pasted"
              rows={4}
              maxLength={limits.resumeText}
              className="field"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="Paste the text of your resume or LinkedIn profile"
            />
          </div>
        </>
      ) : null}

      {!p && mode === "none" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="name" className="mb-1.5 block text-sm font-semibold">
                Your name
              </label>
              <input
                id="name"
                autoComplete="name"
                className="field"
                maxLength={120}
                value={about.name}
                onChange={(e) => setAbout({ ...about, name: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="phone" className="mb-1.5 block text-sm font-semibold">
                Phone
              </label>
              <input
                id="phone"
                type="tel"
                autoComplete="tel"
                className="field"
                maxLength={40}
                placeholder="e.g. +91 98765 43210"
                value={about.phone}
                onChange={(e) => setAbout({ ...about, phone: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className="field"
                maxLength={160}
                placeholder="e.g. name@gmail.com"
                value={about.email}
                onChange={(e) => setAbout({ ...about, email: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label htmlFor="about" className="block text-sm font-semibold">
              Tell us about yourself
            </label>
            <p id="about-hint" className="mb-1.5 text-sm text-muted">
              Write it like a chat message, in any language. Short notes are enough.
            </p>
            <textarea
              id="about"
              rows={7}
              maxLength={limits.resumeText}
              aria-describedby="about-hint"
              className="field"
              value={about.text}
              onChange={(e) => setAbout({ ...about, text: e.target.value })}
              placeholder="e.g. I passed 12th in 2023. I worked 1 year in a mobile shop in Lucknow, selling phones and handling bills. I know Excel and speak Hindi and English."
            />
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Add a heading to your notes">
              {prompts.map((x) => (
                <button
                  key={x}
                  type="button"
                  className="min-h-11 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold hover:border-muted"
                  onClick={() => {
                    const gap = about.text.trim() ? "\n\n" : "";
                    setAbout({ ...about, text: `${about.text.trimEnd()}${gap}${x}: ` });
                    document.getElementById("about")?.focus();
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : null}

      <div>
        <label htmlFor="note" className="block text-sm font-semibold">
          Anything new or special to mention? <span className="font-normal text-muted">(optional)</span>
        </label>
        <p id="note-hint" className="mb-1.5 text-sm text-muted">
          A new course, a shared school, your joining date, or how you want it to sound.
        </p>
        <textarea
          id="note"
          rows={3}
          maxLength={limits.note}
          aria-describedby="note-hint"
          className="field"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. The founder and I went to the same school. I can join on 5 January."
        />
      </div>
      <ErrorText id="you-error">{error}</ErrorText>

      <Panel
        open={choosing}
        title="Choose what to use"
        onClose={() => setChoosing(false)}
        footer={
          <button type="button" className="btn btn-main w-full" onClick={() => setChoosing(false)}>
            Use {used === 1 ? "this part" : `these ${used} parts`}
          </button>
        }
      >
        <p className="text-muted">
          Untick anything you want to leave out of this application. It won&apos;t be sent or used.
        </p>
        <div className="my-3 flex gap-2">
          <button type="button" className="btn btn-quiet" onClick={() => save({ off: [] })}>
            Select all
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => save({ off: all.map((f) => f.id) })}>
            Clear all
          </button>
        </div>
        <div className="grid gap-2">
          {all.map((f) => (
            <CheckRow
              key={f.id}
              title={f.title}
              hint={f.detail}
              checked={!off.has(f.id)}
              onChange={(on) => toggle(f.id, on)}
            />
          ))}
        </div>
      </Panel>

      <Panel
        open={editing && Boolean(p)}
        title="Contact details"
        onClose={() => setEditing(false)}
        footer={
          <button type="button" className="btn btn-main w-full" onClick={() => setEditing(false)}>
            Done
          </button>
        }
      >
        {p ? (
          <div className="grid gap-4">
            {contactFields.map(([key, label, type]) => (
              <div key={key}>
                <label htmlFor={`c-${key}`} className="mb-1.5 block text-sm font-semibold">
                  {label}
                </label>
                <input
                  id={`c-${key}`}
                  type={type}
                  className="field"
                  maxLength={120}
                  value={p[key]}
                  onChange={(e) => setContact({ [key]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <label htmlFor="c-links" className="block text-sm font-semibold">
                Links
              </label>
              <p className="mb-1.5 text-sm text-muted">LinkedIn, portfolio or website. One on each line.</p>
              <textarea
                id="c-links"
                rows={3}
                className="field"
                defaultValue={p.links.map((l) => l.url).join("\n")}
                onBlur={(e) => {
                  const urls = e.target.value.split("\n").map((x) => x.trim());
                  setContact({
                    links: urls
                      .filter(Boolean)
                      .slice(0, 10)
                      .map((url) => ({ label: "", url })),
                  });
                }}
              />
            </div>
          </div>
        ) : null}
      </Panel>
    </section>
  );
}
