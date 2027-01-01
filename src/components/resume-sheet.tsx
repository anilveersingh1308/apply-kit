"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { CropStage } from "@/components/tools/crop-stage";
import { dates, defaultHeadings } from "@/lib/profile";
import { cut, encode, FileError, openPicture } from "@/lib/media/image";
import { largest, type Rect } from "@/lib/media/geometry";
import type { Fit } from "@/lib/render/fit";
import { metrics, PHOTO } from "@/lib/render/fit";
import { looks, isRightToLeft, type Look } from "@/lib/render/look";
import { contactHref, contactPieces, heading, isBuiltIn, most, move, pieces } from "@/lib/resume";
import { sectionIds, type Kit, type Profile, type Resume, type SectionId } from "@/lib/schema";
import { Panel } from "./ui";

type Change = (fn: (kit: Kit) => Kit, tag?: string) => void;

type FieldProps = {
  value: string;
  label: string;
  editing: boolean;
  onChange: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
};

function Field({ value, label, editing, onChange, multiline, placeholder }: FieldProps) {
  if (!editing) return value ? <span>{value}</span> : null;
  const className = "field my-0.5 min-w-0 px-2 py-1";
  return multiline ? (
    <textarea
      aria-label={label}
      className={`${className} min-h-16 leading-snug`}
      value={value}
      placeholder={placeholder ?? label}
      onChange={(e) => onChange(e.target.value)}
    />
  ) : (
    <input
      aria-label={label}
      className={className}
      value={value}
      placeholder={placeholder ?? label}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Action({
  children,
  label,
  onClick,
  disabled,
  quiet = false,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn min-h-9 px-2 py-1 text-sm ${quiet ? "btn-quiet" : ""}`}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function EntryActions({
  label,
  index,
  length,
  moveEntry,
  removeEntry,
}: {
  label: string;
  index: number;
  length: number;
  moveEntry: (step: number) => void;
  removeEntry: () => void;
}) {
  return (
    <div className="my-1 flex flex-wrap gap-1 print:hidden">
      <Action label={`Move ${label} ${index + 1} up`} disabled={index === 0} onClick={() => moveEntry(-1)}>
        <ArrowUp size={15} aria-hidden />
      </Action>
      <Action label={`Move ${label} ${index + 1} down`} disabled={index === length - 1} onClick={() => moveEntry(1)}>
        <ArrowDown size={15} aria-hidden />
      </Action>
      <Action label={`Remove ${label} ${index + 1}`} onClick={removeEntry}>
        <Trash2 size={15} aria-hidden />
      </Action>
    </div>
  );
}

function Lines({
  values,
  label,
  editing,
  edit,
  maximum,
  gap,
}: {
  values: string[];
  label: string;
  editing: boolean;
  edit: (fn: (items: string[]) => void, tag: string) => void;
  maximum: number;
  gap: number;
}) {
  const shown = values.map((value, index) => ({ value, index })).filter((x) => editing || x.value.trim());
  return (
    <>
      {shown.length ? (
        <ul className="ms-[1.15em] list-disc">
          {shown.map(({ value, index }) => (
            <li key={index} style={{ marginBottom: `${gap}pt` }}>
              <Field
                value={value}
                label={`${label}, line ${index + 1}`}
                editing={editing}
                onChange={(v) => edit((items) => void (items[index] = v), `${label}.${index}`)}
              />
              {editing ? (
                <>
                  <Action
                    quiet
                    label={`Move ${label.toLowerCase()} line ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => edit((items) => move(items, index, index - 1), "")}
                  >
                    <ArrowUp size={16} aria-hidden />
                  </Action>
                  <Action
                    quiet
                    label={`Move ${label.toLowerCase()} line ${index + 1} down`}
                    disabled={index === values.length - 1}
                    onClick={() => edit((items) => move(items, index, index + 1), "")}
                  >
                    <ArrowDown size={16} aria-hidden />
                  </Action>
                  <Action
                    quiet
                    label={`Remove ${label.toLowerCase()} line ${index + 1}`}
                    onClick={() => edit((items) => void items.splice(index, 1), "")}
                  >
                    <Trash2 size={16} aria-hidden />
                  </Action>
                </>
              ) : editing ? (
                <p className="text-xs text-muted">Maximum {maximum} lines.</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {editing && values.length < maximum ? (
        <button
          type="button"
          className="btn btn-quiet min-h-9 px-2 py-1 text-sm print:hidden"
          onClick={() => edit((items) => void items.push(""), "")}
        >
          <Plus size={16} aria-hidden /> Add a line
        </button>
      ) : null}
    </>
  );
}

function PhotoEditor({
  photo,
  editing,
  onChange,
}: {
  photo: string;
  editing: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const open = async (file?: File) => {
    setError("");
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WebP photo under 10 MB.");
      return;
    }
    try {
      const canvas = await openPicture(file);
      setPicture(canvas);
      setRect(largest(canvas, PHOTO.width / PHOTO.height));
    } catch (e) {
      setError(e instanceof FileError ? e.message : "That photo could not be opened. Try another image.");
    }
  };

  const save = async () => {
    if (!picture || !rect) return;
    setBusy(true);
    setError("");
    try {
      const cropped = cut(picture, rect, { width: 252, height: 324 }, "#fff");
      const made = await encode(cropped, { format: "jpg", maxKB: 60, fixedSize: true });
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error()));
        reader.onerror = () => reject(new Error("This browser couldn't read the cropped photo."));
        reader.readAsDataURL(made.blob);
      });
      onChange(data);
      setPicture(null);
    } catch (e) {
      setError(e instanceof FileError ? e.message : "This browser couldn't save the photo. Try a smaller image.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-start gap-3">
      {photo ? (
        <Image
          src={photo}
          alt="Profile photo"
          width={252}
          height={324}
          unoptimized
          className="h-[81pt] w-[63pt] shrink-0 rounded object-cover"
        />
      ) : null}
      {editing ? (
        <div className="grid gap-1 print:hidden">
          <label htmlFor={id} className="btn min-h-9 px-2 py-1 text-sm">
            {photo ? "Replace photo" : "Add a photo"}
          </label>
          <input
            id={id}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose a profile photo"
            onChange={(e) => {
              void open(e.target.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
          <p className="max-w-52 text-xs text-muted">Optional; some employers prefer no photo. JPG, PNG or WebP under 10 MB.</p>
          {photo ? (
            <button type="button" className="btn btn-quiet min-h-8 justify-start px-1 py-0 text-sm" onClick={() => onChange("")}>
              <Trash2 size={15} aria-hidden /> Remove photo
            </button>
          ) : null}
          {error ? <p role="alert" className="max-w-56 text-sm text-danger">{error}</p> : null}
        </div>
      ) : null}
      <Panel
        open={Boolean(picture && rect)}
        title="Crop your profile photo"
        onClose={() => setPicture(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setPicture(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-main" disabled={busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Use this photo"}
            </button>
          </div>
        }
      >
        {picture && rect ? (
          <div className="grid gap-3">
            <p className="text-sm text-muted">Move or resize the crop. The image is saved on this device, not sent for writing.</p>
            <CropStage picture={picture} rect={rect} ratio={PHOTO.width / PHOTO.height} onChange={setRect} tall />
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

type Props = {
  resume: Resume;
  look: Look;
  fit: Fit;
  editing: boolean;
  change: Change;
};

export function ResumeSheet({ resume, look, fit, editing, change }: Props) {
  const p = resume.profile;
  const s = looks[look.style];
  const m = metrics(look.style, fit);
  const editProfile = (fn: (profile: Profile) => void, tag = "") =>
    change((kit) => {
      if (!kit.resume) return kit;
      const profile = structuredClone(kit.resume.profile);
      fn(profile);
      return { ...kit, resume: { ...kit.resume, profile } };
    }, tag);
  const editResume = (fn: (value: Resume) => void, tag = "") =>
    change((kit) => {
      if (!kit.resume) return kit;
      const next = structuredClone(kit.resume);
      fn(next);
      return { ...kit, resume: next };
    }, tag);
  const section = (id: string) => {
    if (!isBuiltIn(id)) return (resume.custom?.find((x) => x.id === id)?.items ?? []).some((x) => x.trim());
    const pItems = p[id as SectionId];
    return id === "summary"
      ? Boolean(p.summary)
      : id === "skills"
        ? p.skills.some((x) => x.items.some((y) => y.trim()))
        : id === "experience"
          ? p.experience.some((x) => x.title || x.org || x.bullets.some((y) => y.trim()))
          : id === "projects"
            ? p.projects.some((x) => x.name || x.url || x.bullets.some((y) => y.trim()))
            : id === "education"
              ? p.education.some((x) => x.degree || x.school)
              : id === "certifications"
                ? p.certifications.some((x) => x.name || x.issuer)
                : id === "extras"
                  ? p.extras.some((x) => x.items.some((y) => y.trim()))
                  : Boolean(pItems);
  };
  const moveSection = (index: number, step: number) =>
    editResume((r) => move(r.order, index, index + step));
  const removeSection = (id: string) =>
    editResume((r) => {
      r.order = r.order.filter((x) => x !== id);
      if (!isBuiltIn(id)) {
        r.custom = r.custom.filter((x) => x.id !== id);
        delete r.headings[id];
      }
    });
  const addBuiltIn = (id: SectionId) =>
    editResume((r) => void r.order.push(id));
  const addCustom = () => {
    if (resume.custom.length >= most.custom) return;
    const id = `custom-${crypto.randomUUID()}`;
    editResume((r) => {
      r.custom.push({ id, items: [""] });
      r.headings[id] = "New section";
      r.order.push(id);
    });
  };
  const changeList = (key: "experience" | "projects" | "education" | "skills" | "certifications" | "extras", index: number, field: string, value: string) =>
    editProfile((x) => {
      const row = x[key][index] as unknown as Record<string, unknown>;
      if (field === "items" || field === "bullets")
        row[field] = key === "skills" ? value.split(",").map((x) => x.trim()).filter(Boolean) : value.split(/\n/);
      else row[field] = value;
    }, `resume.${key}.${index}.${field}`);
  const lineEditor = (
    values: string[],
    label: string,
    update: (fn: (items: string[]) => void, tag: string) => void,
    maximum: number = most.jobLines,
  ) => (
    <Lines values={values} label={label} editing={editing} edit={update} maximum={maximum} gap={m.bullet} />
  );
  const field = (value: string, label: string, set: (value: string) => void, multiline = false) => (
    <Field value={value} label={label} editing={editing} onChange={set} multiline={multiline} />
  );
  const addEntry = (key: "experience" | "projects" | "education" | "skills" | "certifications" | "extras") =>
    editProfile((x) => {
      const blank = {
        experience: { title: "", org: "", location: "", start: "", end: "", bullets: [""] },
        projects: { name: "", url: "", tech: "", bullets: [""] },
        education: { degree: "", school: "", location: "", start: "", end: "", score: "" },
        skills: { group: "", items: [""] },
        certifications: { name: "", issuer: "", date: "" },
        extras: { heading: "", items: [""] },
      }[key];
      const maximum = most[key];
      if (x[key].length < maximum) x[key].push(blank as never);
    });
  const removeEntry = (key: "experience" | "projects" | "education" | "skills" | "certifications" | "extras", index: number) =>
    editProfile((x) => void x[key].splice(index, 1));
  const moveEntry = (key: "experience" | "projects" | "education" | "skills" | "certifications" | "extras", index: number, step: number) =>
    editProfile((x) => {
      if (key === "experience") move(x.experience, index, index + step);
      else if (key === "projects") move(x.projects, index, index + step);
      else if (key === "education") move(x.education, index, index + step);
      else if (key === "skills") move(x.skills, index, index + step);
      else if (key === "certifications") move(x.certifications, index, index + step);
      else move(x.extras, index, index + step);
    });
  const headingValue = (id: string) => heading(resume, id) || "Section";
  const sectionBody = (id: string): ReactNode => {
    if (!isBuiltIn(id)) {
      const c = resume.custom.find((x) => x.id === id);
      if (!c) return null;
      return (
        <>
          {lineEditor(
            c.items,
            headingValue(id),
            (fn, tag) =>
            editResume((r) => {
              const target = r.custom.find((x) => x.id === id);
              if (target) fn(target.items);
            }, `resume.custom.${id}.${tag}`),
            most.customLines,
          )}
        </>
      );
    }
    if (id === "summary")
      return field(p.summary, "Summary", (v) => editProfile((x) => void (x.summary = v), "resume.summary"), true);
    if (id === "skills")
      return (
        <div className="grid" style={{ gap: `${m.row}pt` }}>
          {p.skills.map((g, i) => (
            <div key={i} className="flex flex-wrap items-start gap-1">
              <b>{field(g.group, `Skill group ${i + 1}`, (v) => changeList("skills", i, "group", v))}{g.group ? ": " : ""}</b>
              {field(g.items.join(", "), `Skills in group ${i + 1}`, (v) => changeList("skills", i, "items", v))}
              {editing ? <EntryActions label="skill group" index={i} length={p.skills.length} moveEntry={(step) => moveEntry("skills", i, step)} removeEntry={() => removeEntry("skills", i)} /> : null}
            </div>
          ))}
          {editing && p.skills.length < most.skills ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => addEntry("skills")}><Plus size={16} aria-hidden /> Add a skill group</button> : null}
        </div>
      );
    if (id === "experience")
      return (
        <>
          {p.experience.map((e, i) => (
            <div key={i} className="break-inside-avoid" style={{ marginBottom: `${m.entry}pt` }}>
              {editing ? (
                <div className="grid gap-1 sm:grid-cols-2">
                  {field(e.title, `Job title ${i + 1}`, (v) => changeList("experience", i, "title", v))}
                  {field(e.org, `Employer ${i + 1}`, (v) => changeList("experience", i, "org", v))}
                  {field(e.location, `Work location ${i + 1}`, (v) => changeList("experience", i, "location", v))}
                  <div className="flex gap-1">
                    {field(e.start, `Start date ${i + 1}`, (v) => changeList("experience", i, "start", v))}
                    {field(e.end, `End date ${i + 1}`, (v) => changeList("experience", i, "end", v))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap justify-between gap-x-4">
                  <div className="min-w-0"><b>{e.title || e.org}</b>{e.title && e.org ? `, ${e.org}` : ""}{e.location ? `, ${e.location}` : ""}</div>
                  <div className="shrink-0">{dates(e.start, e.end === "present" ? "Present" : e.end)}</div>
                </div>
              )}
              {lineEditor(e.bullets, `Work experience ${i + 1}`, (fn, tag) => editProfile((x) => fn(x.experience[i].bullets), `resume.experience.${i}.bullets.${tag}`), most.jobLines)}
              {editing ? <EntryActions label="job" index={i} length={p.experience.length} moveEntry={(step) => moveEntry("experience", i, step)} removeEntry={() => removeEntry("experience", i)} /> : null}
            </div>
          ))}
          {editing && p.experience.length < most.experience ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => addEntry("experience")}><Plus size={16} aria-hidden /> Add a job</button> : null}
        </>
      );
    if (id === "projects")
      return (
        <>
          {p.projects.map((e, i) => (
            <div key={i} className="break-inside-avoid" style={{ marginBottom: `${m.entry}pt` }}>
              {editing ? (
                <div className="grid gap-1 sm:grid-cols-2">
                  {field(e.name, `Project name ${i + 1}`, (v) => changeList("projects", i, "name", v))}
                  {field(e.url, `Project URL ${i + 1}`, (v) => changeList("projects", i, "url", v))}
                  {field(e.tech, `Project technologies ${i + 1}`, (v) => changeList("projects", i, "tech", v))}
                </div>
              ) : (
                <b>{e.name}{e.url ? <> | {pieces(e.url).map((x, n) => x.href ? <a key={n} href={x.href} target="_blank" rel="noopener noreferrer">{x.text}</a> : x.text)}</> : null}</b>
              )}
              {lineEditor(e.bullets, `Project ${i + 1}`, (fn, tag) => editProfile((x) => fn(x.projects[i].bullets), `resume.projects.${i}.bullets.${tag}`), most.projectLines)}
              {e.tech && !editing ? <p className="ms-[1.15em] italic">{e.tech}</p> : null}
              {editing ? <EntryActions label="project" index={i} length={p.projects.length} moveEntry={(step) => moveEntry("projects", i, step)} removeEntry={() => removeEntry("projects", i)} /> : null}
            </div>
          ))}
          {editing && p.projects.length < most.projects ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => addEntry("projects")}><Plus size={16} aria-hidden /> Add a project</button> : null}
        </>
      );
    if (id === "education")
      return (
        <>
          {p.education.map((e, i) => (
            <div key={i} style={{ marginBottom: `${m.row}pt` }}>
              {editing ? (
                <div className="grid gap-1 sm:grid-cols-2">
                  {field(e.degree, `Degree ${i + 1}`, (v) => changeList("education", i, "degree", v))}
                  {field(e.school, `School ${i + 1}`, (v) => changeList("education", i, "school", v))}
                  {field(e.location, `Education location ${i + 1}`, (v) => changeList("education", i, "location", v))}
                  {field(e.start, `Education start date ${i + 1}`, (v) => changeList("education", i, "start", v))}
                  {field(e.end, `Education end date ${i + 1}`, (v) => changeList("education", i, "end", v))}
                  {field(e.score, `Grade ${i + 1}`, (v) => changeList("education", i, "score", v))}
                </div>
              ) : (
                <div className="flex flex-wrap justify-between gap-x-4"><div><b>{e.degree || e.school}</b>{e.degree && e.school ? `, ${e.school}` : ""}{e.location ? `, ${e.location}` : ""}</div><span>{[dates(e.start, e.end), e.score].filter(Boolean).join(" | ")}</span></div>
              )}
              {editing ? <EntryActions label="education" index={i} length={p.education.length} moveEntry={(step) => moveEntry("education", i, step)} removeEntry={() => removeEntry("education", i)} /> : null}
            </div>
          ))}
          {editing && p.education.length < most.education ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => addEntry("education")}><Plus size={16} aria-hidden /> Add education</button> : null}
        </>
      );
    if (id === "certifications")
      return (
        <>
          {p.certifications.map((c, i) => (
            <div key={i} style={{ marginBottom: `${m.row}pt` }}>
              {editing ? (
                <div className="grid gap-1 sm:grid-cols-3">
                  {field(c.name, `Certificate name ${i + 1}`, (v) => changeList("certifications", i, "name", v))}
                  {field(c.issuer, `Certificate issuer ${i + 1}`, (v) => changeList("certifications", i, "issuer", v))}
                  {field(c.date, `Certificate date ${i + 1}`, (v) => changeList("certifications", i, "date", v))}
                </div>
              ) : (
                <div className="flex gap-2"><span>•</span><span>{[c.name, c.issuer, c.date].filter(Boolean).join(", ")}</span></div>
              )}
              {editing ? <EntryActions label="certificate" index={i} length={p.certifications.length} moveEntry={(step) => moveEntry("certifications", i, step)} removeEntry={() => removeEntry("certifications", i)} /> : null}
            </div>
          ))}
          {editing && p.certifications.length < most.certifications ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => addEntry("certifications")}><Plus size={16} aria-hidden /> Add a certificate</button> : null}
        </>
      );
    return (
      <>
        {p.extras.map((e, i) => (
          <div key={i} style={{ marginBottom: `${m.row}pt` }}>
            {editing ? field(e.heading, `Additional information heading ${i + 1}`, (v) => changeList("extras", i, "heading", v)) : e.heading ? <b>{e.heading}: </b> : null}
            {e.heading && !editing ? " " : null}
            {lineEditor(e.items, `Additional information ${i + 1}`, (fn, tag) => editProfile((x) => fn(x.extras[i].items), `resume.extras.${i}.items.${tag}`), most.customLines)}
            {editing ? <EntryActions label="additional information" index={i} length={p.extras.length} moveEntry={(step) => moveEntry("extras", i, step)} removeEntry={() => removeEntry("extras", i)} /> : null}
          </div>
        ))}
        {editing && p.extras.length < most.extras ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => addEntry("extras")}><Plus size={16} aria-hidden /> Add information</button> : null}
      </>
    );
  };
  const visibleIds = resume.order.filter((id) => editing || section(id));
  const notAdded = sectionIds.filter((id) => !resume.order.includes(id));
  const contact = contactPieces(p);

  return (
    <article
      dir={isRightToLeft(`${p.name}\n${p.summary}`) ? "rtl" : "ltr"}
      aria-label="Resume"
      className="sheet mx-auto w-full max-w-[794px] border border-line shadow-sm"
      style={{
        "--fit": fit.k,
        fontSize: `${m.body}pt`,
        lineHeight: m.line,
        padding: `${m.pad}pt 44pt`,
      } as CSSProperties}
    >
      <header
        className={`flex items-start gap-3 ${editing ? "flex-col sm:flex-row" : ""} ${s.center ? "justify-center text-center" : ""}`}
      >
        <PhotoEditor
          photo={resume.photo ?? ""}
          editing={editing}
          onChange={(photo) => editResume((r) => void (r.photo = photo), "resume.photo")}
        />
        <div className={`min-w-0 flex-1 ${editing ? "w-full sm:w-auto" : ""}`}>
          <h3 className="tracking-normal" style={{ color: s.accent, fontSize: `${m.name}pt`, fontFamily: "inherit" }}>
            <b>{field(p.name, "Name", (v) => editProfile((x) => void (x.name = v), "resume.name"))}</b>
          </h3>
          <p style={{ fontSize: `${m.headline}pt` }} className="font-bold">
            {field(p.headline, "Headline", (v) => editProfile((x) => void (x.headline = v), "resume.headline"))}
          </p>
          {editing ? (
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {field(p.phone, "Phone", (v) => editProfile((x) => void (x.phone = v), "resume.phone"))}
              {field(p.email, "Email", (v) => editProfile((x) => void (x.email = v), "resume.email"))}
              {field(p.location, "Location", (v) => editProfile((x) => void (x.location = v), "resume.location"))}
              {p.links.map((l, i) => (
                <div key={i} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                  {field(l.label, `Contact label ${i + 1}`, (v) => editProfile((x) => void (x.links[i].label = v), `resume.links.${i}.label`))}
                  {field(l.url, `Contact email, phone or URL ${i + 1}`, (v) => editProfile((x) => void (x.links[i].url = v), `resume.links.${i}.url`))}
                  <Action quiet label={`Remove contact ${i + 1}`} onClick={() => editProfile((x) => void x.links.splice(i, 1))}><Trash2 size={15} aria-hidden /></Action>
                </div>
              ))}
              {p.links.length < most.links ? <button type="button" className="btn btn-quiet min-h-9 justify-start px-2 py-1 text-sm" onClick={() => editProfile((x) => void x.links.push({ label: "Link", url: "" }))}>
                <Plus size={16} aria-hidden /> Add contact or link
              </button> : <p className="text-xs text-muted">Maximum {most.links} contacts and links.</p>}
            </div>
          ) : (
            <p className="break-words">
              {contact.map((c, i) => {
                const href = contactHref(c.href ?? "");
                return (
                  <span key={i}>
                    {i ? "\u00a0 | \u00a0" : ""}
                    {href ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" style={{ color: s.accent }}>{c.text}</a> : c.text}
                  </span>
                );
              })}
            </p>
          )}
        </div>
      </header>

      {visibleIds.map((id, index) => (
        <section key={id} className="break-inside-auto">
          <div className="flex items-center gap-2">
            <h4
              className="min-w-0 flex-1 break-after-avoid font-bold tracking-normal"
              style={{
                color: s.accent,
                fontSize: `${m.heading}pt`,
                textTransform: s.upper ? "uppercase" : "none",
                borderBottom: s.rule ? `1px solid ${s.accent}` : undefined,
                marginTop: `${m.headTop}pt`,
                marginBottom: `${m.headBottom}pt`,
              }}
            >
              {editing
                ? field(
                    headingValue(id),
                    `${isBuiltIn(id) ? "Section" : "Custom section"} heading: ${defaultHeadings[id as SectionId] ?? "custom"}`,
                    (v) => editResume((r) => void (r.headings[id] = v), `resume.heading.${id}`),
                  )
                : headingValue(id)}
            </h4>
            {editing ? (
              <div className="flex shrink-0 gap-1 print:hidden">
                <Action label={`Move ${headingValue(id)} up`} disabled={index === 0} onClick={() => moveSection(index, -1)}><ArrowUp size={16} aria-hidden /></Action>
                <Action label={`Move ${headingValue(id)} down`} disabled={index === visibleIds.length - 1} onClick={() => moveSection(index, 1)}><ArrowDown size={16} aria-hidden /></Action>
                <Action label={`Remove ${headingValue(id)} section`} onClick={() => removeSection(id)}><Trash2 size={16} aria-hidden /></Action>
              </div>
            ) : null}
          </div>
          {sectionBody(id)}
        </section>
      ))}

      {editing ? (
        <div className="mt-4 grid gap-2 border-t border-line pt-3 print:hidden">
          <b>Add a section</b>
          <div className="flex flex-wrap gap-2">
            {notAdded.map((id) => (
              <button type="button" className="btn min-h-9 px-2 py-1 text-sm" key={id} onClick={() => addBuiltIn(id)}>
                <Plus size={15} aria-hidden /> {defaultHeadings[id]}
              </button>
            ))}
            {resume.custom.length < most.custom ? <button type="button" className="btn min-h-9 px-2 py-1 text-sm" onClick={addCustom}>
              <Plus size={15} aria-hidden /> Custom section
            </button> : <p className="text-xs text-muted">Maximum {most.custom} custom sections.</p>}
          </div>
        </div>
      ) : null}
    </article>
  );
}
