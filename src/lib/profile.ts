import { supported } from "./facts";
import { sectionIds, type Job, type Profile, type Resume, type SectionId, type Tailored } from "./schema";

export const emptyProfile: Profile = {
  language: "",
  name: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  links: [],
  summary: "",
  experience: [],
  projects: [],
  education: [],
  skills: [],
  certifications: [],
  extras: [],
};

export const emptyJob: Job = {
  title: "",
  company: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  location: "",
  countryCode: "",
  deadline: "",
  howToApply: "",
};

export const defaultHeadings: Record<SectionId, string> = {
  summary: "Summary",
  skills: "Key skills",
  experience: "Work experience",
  projects: "Projects",
  education: "Education",
  certifications: "Certifications",
  extras: "Additional information",
};

export type Fact = { id: string; section: SectionId; title: string; detail: string };

const join = (...parts: string[]) => parts.filter(Boolean).join(", ");
export const dates = (start: string, end: string) =>
  [start, end === "present" ? "Present" : end].filter(Boolean).join(" – ");

/** Every part of a profile the person can switch on or off for one application. */
export function facts(p: Profile): Fact[] {
  const out: Fact[] = [];
  if (p.summary) out.push({ id: "summary", section: "summary", title: "Your summary", detail: p.summary });
  p.experience.forEach((e, i) =>
    out.push({
      id: `experience.${i}`,
      section: "experience",
      title: join(e.title, e.org) || "Work",
      detail: dates(e.start, e.end),
    }),
  );
  p.projects.forEach((e, i) =>
    out.push({ id: `projects.${i}`, section: "projects", title: e.name || "Project", detail: e.tech }),
  );
  p.education.forEach((e, i) =>
    out.push({
      id: `education.${i}`,
      section: "education",
      title: join(e.degree, e.school) || "Education",
      detail: [dates(e.start, e.end), e.score].filter(Boolean).join(" · "),
    }),
  );
  p.skills.forEach((e, i) =>
    out.push({ id: `skills.${i}`, section: "skills", title: e.group || "Skills", detail: e.items.join(", ") }),
  );
  p.certifications.forEach((e, i) =>
    out.push({ id: `certifications.${i}`, section: "certifications", title: e.name, detail: join(e.issuer, e.date) }),
  );
  p.extras.forEach((e, i) =>
    out.push({ id: `extras.${i}`, section: "extras", title: e.heading || "More", detail: e.items.join(", ") }),
  );
  return out;
}

/** Removes switched-off facts before anything is sent, so the writer never sees them. */
export function withoutFacts(p: Profile, off: ReadonlySet<string>): Profile {
  const keep = <T>(section: string, items: T[]) => items.filter((_, i) => !off.has(`${section}.${i}`));
  return {
    ...p,
    summary: off.has("summary") ? "" : p.summary,
    experience: keep("experience", p.experience),
    projects: keep("projects", p.projects),
    education: keep("education", p.education),
    skills: keep("skills", p.skills),
    certifications: keep("certifications", p.certifications),
    extras: keep("extras", p.extras),
  };
}

/** Turns a name typed in capitals into normal case. */
export const tidyName = (name: string) =>
  name.length > 3 && name === name.toUpperCase() && /^[\p{Script=Latin} .'’-]+$/u.test(name)
    ? name.toLowerCase().replace(/(^|[\s.'’-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
    : name;

export const hasContent = (p: Profile) =>
  Boolean(p.name || p.summary || p.experience.length || p.projects.length || p.education.length || p.skills.length);

export function profileText(p: Profile): string {
  const strings: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(p);
  return strings.filter(Boolean).join("\n");
}

export const sameTongue = (a: string, b: string) => {
  const base = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}]+/gu, " ")
      .trim()
      .split(" ")[0];
  return !a || !b || base(a) === base(b);
};

/**
 * Builds the resume from the person's own record. The writer only supplies wording and order:
 * employers, schools, dates, marks and links are always copied from the source.
 */
/** A translated date is accepted only when its numbers are untouched. */
const sameDigits = (a: string, b: string) => Boolean(a) && a.replace(/\D/g, "") === b.replace(/\D/g, "");

/** Bullets of one sentence end without a full stop, so a list looks the same throughout. */
const tidyBullets = (items: string[]) => items.map((b) => (/[.!?]\s/.test(b) ? b : b.replace(/(?<!\betc)\.$/, "")));

export type Merged = {
  resume: Resume;
  leftOut: { projects: number[]; certifications: number[] };
  suggestedSkills: string[];
};

export function mergeResume(source: Profile, t: Tailored, note = ""): Merged {
  const translating = !sameTongue(source.language, t.language);
  const r = t.resume;
  const byIndex = <T extends { i: number }>(items: T[], i: number) => items.find((x) => x.i === i);

  const experience = source.experience.map((e, i) => {
    const edit = byIndex(r.experience, i);
    return {
      ...e,
      title: translating && edit?.title ? edit.title : e.title,
      start: translating && edit && sameDigits(edit.start, e.start) ? edit.start : e.start,
      end: translating && edit && sameDigits(edit.end, e.end) ? edit.end : e.end,
      bullets: tidyBullets(edit?.bullets.length ? edit.bullets : e.bullets),
    };
  });
  const education = source.education.map((e, i) => {
    const edit = byIndex(r.education, i);
    return { ...e, degree: translating && edit?.degree ? edit.degree : e.degree };
  });

  const seen = new Set<number>();
  const pick = (indexes: number[], length: number) =>
    indexes.filter((i) => i >= 0 && i < length && !seen.has(i) && seen.add(i));
  let projectOrder = pick(
    r.projects.map((p) => p.i),
    source.projects.length,
  );
  if (!projectOrder.length) projectOrder = source.projects.map((_, i) => i);
  const projects = projectOrder.map((i) => {
    const edit = byIndex(r.projects, i);
    return {
      ...source.projects[i],
      name: translating && edit?.name ? edit.name : source.projects[i].name,
      bullets: tidyBullets(edit?.bullets.length ? edit.bullets : source.projects[i].bullets),
    };
  });
  seen.clear();
  let certificateOrder = pick(r.certifications, source.certifications.length);
  if (!certificateOrder.length) certificateOrder = source.certifications.map((_, i) => i);

  // In the same language a skill must be traceable to the person's own words. The rest become suggestions.
  const evidence = `${profileText(source)}\n${note}`;
  const suggestedSkills: string[] = [];
  const skills = r.skills
    .map((s) => ({
      // "Digital Marketing: Digital Marketing" says nothing twice.
      group: s.items.length === 1 && s.items[0].toLowerCase() === s.group.toLowerCase() ? "" : s.group,
      items: s.items.filter((item) => translating || supported(item, evidence) || (suggestedSkills.push(item), false)),
    }))
    .filter((s) => s.items.length);
  const fromNote = note.trim() ? r.fromNote : { certifications: [], extras: [] };
  const extraCertificates = fromNote.certifications.filter(
    (c) => c.name && (translating || supported(`${c.name} ${c.issuer}`, note)),
  );
  const extras = [
    ...source.extras.map((e, i) => {
      const edit = byIndex(r.extras, i);
      return translating && edit?.heading && edit.items.length === e.items.length
        ? { heading: edit.heading, items: edit.items }
        : e;
    }),
    ...fromNote.extras.filter((e) => e.items.length && (translating || supported(e.items.join(" "), note))),
  ];

  const wanted = r.order.filter((s): s is SectionId => (sectionIds as readonly string[]).includes(s));
  const order = [...new Set<SectionId>([...wanted, ...sectionIds])];
  const headings = translating || !sameTongue(t.language, "English") ? r.headings : {};

  return {
    resume: {
      profile: {
        ...source,
        headline: r.headline || source.headline || t.job.title,
        summary: r.summary || source.summary,
        skills: skills.length ? skills : source.skills,
        experience,
        education,
        projects,
        certifications: [...extraCertificates, ...certificateOrder.map((i) => source.certifications[i])],
        extras,
      },
      order,
      headings,
      custom: [],
      photo: "",
    },
    suggestedSkills: [...new Set(suggestedSkills)].slice(0, 10),
    leftOut: {
      projects: source.projects.map((_, i) => i).filter((i) => !projectOrder.includes(i)),
      certifications: source.certifications.map((_, i) => i).filter((i) => !certificateOrder.includes(i)),
    },
  };
}

export function safeUrl(url: string): string | null {
  const value = url.trim();
  if (!value) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
