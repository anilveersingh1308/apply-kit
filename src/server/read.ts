import "server-only";
import { profileSchema, type Profile } from "@/lib/schema";
import { emptyProfile, hasContent } from "@/lib/profile";
import { generate } from "./ai";
import { readPrompt } from "./prompts";

const PART = 8500;

/** Splits a long resume at blank lines or line ends so each part fits the free plan's limit. */
export function splitText(text: string, size = PART): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > size) {
    const head = rest.slice(0, size);
    const blank = head.lastIndexOf("\n\n");
    const line = head.lastIndexOf("\n");
    const at = blank > size * 0.6 ? blank : line > size * 0.6 ? line : size;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at);
  }
  if (rest.trim()) parts.push(rest.trim());
  return parts;
}

export function joinProfiles(parts: Profile[]): Profile {
  const all = structuredClone(emptyProfile);
  for (const p of parts) {
    for (const k of ["language", "name", "headline", "email", "phone", "location", "summary"] as const) all[k] ||= p[k];
    all.links.push(...p.links.filter((l) => !all.links.some((x) => x.url === l.url)));
    all.experience.push(...p.experience);
    all.projects.push(...p.projects);
    all.education.push(...p.education);
    all.certifications.push(...p.certifications);
    for (const s of p.skills) {
      const same = all.skills.find((x) => x.group === s.group);
      if (same) same.items.push(...s.items.filter((i) => !same.items.includes(i)));
      else all.skills.push(s);
    }
    for (const e of p.extras) {
      const same = all.extras.find((x) => x.heading === e.heading);
      if (same) same.items.push(...e.items.filter((i) => !same.items.includes(i)));
      else all.extras.push(e);
    }
  }
  return profileSchema.parse(all);
}

/** Null when any part could not be read, so a resume is never silently shortened. */
export async function readProfile(text: string): Promise<Profile | null> {
  const parts = splitText(text);
  const read = await Promise.all(
    parts.map((part, i) =>
      generate(
        "read",
        {
          ...readPrompt,
          user: `<TEXT${parts.length > 1 ? ` part="${i + 1} of ${parts.length}"` : ""}>\n${part}\n</TEXT>`,
          maxTokens: 4200,
          temperature: 0,
        },
        profileSchema,
        (p) => hasContent(p) || p.certifications.length + p.extras.length > 0 || parts.length > 1,
        i,
      ),
    ),
  );
  return read.every((p) => p !== null) ? joinProfiles(read) : null;
}
