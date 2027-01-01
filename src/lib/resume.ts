import { defaultHeadings, profileText, safeUrl, shortUrl } from "./profile";
import type { Profile, Resume, SectionId } from "./schema";
import { sectionIds } from "./schema";

/** The most of each part that is kept, so nothing the person adds is cut when it is saved. */
export const most = {
  links: 10,
  skills: 14,
  experience: 20,
  projects: 20,
  education: 12,
  certifications: 30,
  extras: 10,
  jobLines: 14,
  projectLines: 10,
  custom: 8,
  customLines: 20,
} as const;

export const isBuiltIn = (id: string): id is SectionId => (sectionIds as readonly string[]).includes(id);

/** What is printed above a section. A cleared title goes back to the usual one. */
export const heading = (r: Resume, id: string) =>
  r.headings[id]?.trim() || (isBuiltIn(id) ? defaultHeadings[id] : "");

const lines = (items: string[]) => items.map((x) => x.trim()).filter(Boolean);

/** The resume as it is printed: without empty lines, empty entries and sections that were taken out. */
export function printable(r: Resume): Resume {
  const p = r.profile;
  const on = (id: SectionId) => r.order.includes(id);
  const keep = <T>(id: SectionId, items: T[]) => (on(id) ? items : []);
  return {
    ...r,
    profile: {
      ...p,
      links: p.links.filter((l) => l.url.trim()),
      summary: on("summary") ? p.summary : "",
      skills: keep("skills", p.skills)
        .map((s) => ({ ...s, items: lines(s.items) }))
        .filter((s) => s.items.length),
      experience: keep("experience", p.experience)
        .map((e) => ({ ...e, bullets: lines(e.bullets) }))
        .filter((e) => e.title || e.org || e.bullets.length),
      projects: keep("projects", p.projects)
        .map((e) => ({ ...e, bullets: lines(e.bullets) }))
        .filter((e) => e.name || e.url || e.bullets.length),
      education: keep("education", p.education).filter((e) => e.degree || e.school),
      certifications: keep("certifications", p.certifications).filter((c) => c.name || c.issuer),
      extras: keep("extras", p.extras)
        .map((e) => ({ ...e, items: lines(e.items) }))
        .filter((e) => e.items.length),
    },
    custom: (r.custom ?? [])
      .filter((c) => r.order.includes(c.id))
      .map((c) => ({ ...c, items: lines(c.items) }))
      .filter((c) => c.items.length),
  };
}

export const resumeText = (r: Resume) =>
  [
    profileText(r.profile),
    ...Object.values(r.headings),
    ...(r.custom ?? []).flatMap((c) => c.items),
  ].join("\n");

export type Piece = { text: string; href?: string };

/** A profile address, a second email or a second phone number can all be added under the name. */
export function contactPiece(value: string): Piece {
  const v = value.trim();
  if (/^mailto:/i.test(v)) return { text: v.slice(7), href: safeUrl(v) ?? undefined };
  if (/^tel:/i.test(v)) {
    const phone = v.slice(4).replace(/[^\d+]/g, "");
    return { text: v.slice(4), href: /^\+?\d{7,18}$/.test(phone) ? `tel:${phone}` : undefined };
  }
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(v)) return { text: v, href: `mailto:${v}` };
  if (/^\+?[\d\s().-]{7,20}$/.test(v)) return { text: v, href: `tel:${v.replace(/[^\d+]/g, "")}` };
  if (/\s/.test(v) || !v.includes(".")) return { text: v };
  return { text: shortUrl(v), href: safeUrl(v) ?? undefined };
}

export const contactPieces = (p: Profile): Piece[] => [
  ...(p.phone ? [{ text: p.phone, href: `tel:${p.phone.replace(/[^\d+]/g, "")}` }] : []),
  ...(p.email ? [{ text: p.email, href: `mailto:${p.email}` }] : []),
  ...(p.location ? [{ text: p.location }] : []),
  ...p.links.filter((l) => l.url.trim()).map((l) => contactPiece(l.url)),
];

export const contactHref = (href: string) => {
  if (/^tel:\+?\d{7,18}$/i.test(href)) return href;
  return safeUrl(href);
};

const address = /((?:(?:https?:\/\/|www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.[a-z]{2,})(?:\/[^\s,;)]*)?)/i;

/** Web addresses inside a line become short, working links. */
export const pieces = (text: string): Piece[] =>
  text
    .split(address)
    .map((x, i) => (i % 2 ? { text: shortUrl(x), href: safeUrl(x) ?? undefined } : { text: x }))
    .filter((x) => x.text);

export function move<T>(items: T[], from: number, to: number) {
  if (to < 0 || to >= items.length) return;
  items.splice(to, 0, ...items.splice(from, 1));
}
