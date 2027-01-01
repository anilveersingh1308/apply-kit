import { z } from "zod";

/** AI output and saved browser data are both untrusted, so every field is coerced and capped. */
const text = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : ""),
    z.string().transform((s) =>
      s
        .replace(/\u0000/g, "")
        .trim()
        .slice(0, max),
    ),
  );

const list = <T extends z.ZodType>(item: T, max: number) =>
  z.preprocess((v) => (Array.isArray(v) ? v.filter((x) => x != null && x !== "").slice(0, max) : []), z.array(item));

const object = <T extends z.ZodRawShape>(shape: T) =>
  z.preprocess((v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), z.object(shape));

const index = z.coerce.number().int().min(0).max(99).catch(-1);

/** Our own PDF reader once added this label. It was never the person's heading. */
const extraHeading = text(80).transform((h) => (/^links in this document:?$/i.test(h) ? "Links" : h));

export const linkSchema = object({ label: text(80), url: text(400) });

export const profileSchema = object({
  language: text(40),
  name: text(120),
  headline: text(160),
  email: text(160),
  phone: text(40),
  location: text(160),
  links: list(linkSchema, 10),
  summary: text(1500),
  experience: list(
    object({
      title: text(160),
      org: text(160),
      location: text(120),
      start: text(40),
      end: text(40),
      bullets: list(text(500), 14),
    }),
    20,
  ),
  projects: list(object({ name: text(160), url: text(400), tech: text(300), bullets: list(text(500), 10) }), 20),
  education: list(
    object({
      degree: text(200),
      school: text(200),
      location: text(120),
      start: text(40),
      end: text(40),
      score: text(80),
    }),
    12,
  ),
  skills: list(object({ group: text(80), items: list(text(80), 40) }), 14),
  certifications: list(object({ name: text(200), issuer: text(160), date: text(40) }), 30),
  extras: list(object({ heading: extraHeading, items: list(text(400), 20) }), 10),
});
export type Profile = z.infer<typeof profileSchema>;

export const sectionIds = [
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
  "certifications",
  "extras",
] as const;
export type SectionId = (typeof sectionIds)[number];

export const resumeSchema = z.object({
  profile: profileSchema,
  /** Built-in sections and the ids in `custom`, from top to bottom. A section that isn't here isn't printed. */
  order: z.array(z.string()),
  headings: z.record(z.string(), z.string()),
  custom: list(object({ id: text(60), items: list(text(500), 20) }), 8),
  /** A small JPEG. It stays outside `profile`, because the profile is sent to the AI service. */
  photo: z
    .string()
    .max(90_000)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
    .or(z.literal(""))
    .catch(""),
});
export type Resume = z.infer<typeof resumeSchema>;

export const jobSchema = object({
  title: text(160),
  company: text(160),
  contactName: text(120),
  contactEmail: text(160),
  contactPhone: text(40),
  location: text(160),
  countryCode: text(2),
  deadline: text(80),
  howToApply: text(400),
});
export type Job = z.infer<typeof jobSchema>;

export const matchSchema = object({
  strong: list(object({ need: text(200), proof: text(300) }), 8),
  gaps: list(object({ need: text(200), tip: text(300) }), 6),
});

export const tailorSchema = object({
  language: text(40),
  job: jobSchema,
  match: matchSchema,
  resume: object({
    headline: text(160),
    summary: text(1200),
    skills: list(object({ group: text(80), items: list(text(80), 30) }), 10),
    experience: list(
      object({ i: index, title: text(160), start: text(40), end: text(40), bullets: list(text(500), 8) }),
      20,
    ),
    projects: list(object({ i: index, name: text(160), bullets: list(text(500), 6) }), 20),
    education: list(object({ i: index, degree: text(200) }), 12),
    extras: list(object({ i: index, heading: text(80), items: list(text(400), 20) }), 10),
    certifications: list(index, 30),
    fromNote: object({
      certifications: list(object({ name: text(200), issuer: text(160), date: text(40) }), 6),
      extras: list(object({ heading: text(80), items: list(text(300), 6) }), 4),
    }),
    order: list(z.string(), 10),
    headings: z.record(z.string(), z.string()).catch({}),
  }),
});
export type Tailored = z.infer<typeof tailorSchema>;

export const reviewSchema = object({
  edits: list(object({ id: text(40), find: text(700), replace: text(700) }), 40),
});
export type Edit = z.infer<typeof reviewSchema>["edits"][number];

export const messageIds = [
  "email",
  "cover_letter",
  "follow_up_1",
  "follow_up_2",
  "whatsapp",
  "linkedin",
  "referral",
  "thank_you",
  "interview",
] as const;
export type MessageId = (typeof messageIds)[number];

export const messageSchema = z.object({
  id: z.enum(messageIds),
  subject: text(200),
  body: text(6000),
});
export type Message = z.infer<typeof messageSchema>;

/** Accepts {"email":{...}} as asked for, and the list form some models prefer. */
export const messagesSchema = z.preprocess(
  (v) => {
    const root = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
    const listed = Array.isArray(root.messages) ? root.messages : [];
    const keyed = messageIds
      .filter((id) => root[id])
      .map((id) => {
        const m = root[id];
        return typeof m === "string" ? { id, subject: "", body: m } : { ...(m as object), id };
      });
    return { messages: [...keyed, ...listed].filter((m) => messageSchema.safeParse(m).success) };
  },
  z.object({
    messages: z.array(messageSchema),
  }),
);

export const optionsSchema = z.object({
  docs: z.array(z.enum(messageIds)).max(messageIds.length),
  language: z.string().trim().max(40),
  tone: z.enum(["formal", "warm", "confident", "simple"]),
  length: z.enum(["short", "standard", "detailed"]),
  pages: z.enum(["one", "full"]),
});
export type Options = z.infer<typeof optionsSchema>;

const amount = z.coerce.number().min(0).max(100_000).catch(0);
export const rulesSchema = object({
  files: list(
    object({
      name: text(60),
      kind: z.enum(["photo", "signature", "thumb", "declaration", "pdf", "image"]).catch("image"),
      width: amount,
      height: amount,
      unit: z.enum(["px", "mm", "cm", "in"]).catch("px"),
      minKB: amount,
      maxKB: amount,
      tip: text(200),
    }),
    15,
  ),
});
export type FileRule = z.infer<typeof rulesSchema>["files"][number];

export const limits = { resumeText: 24000, job: 14000, note: 2000, role: 160 };

export const kitRequestSchema = z.object({
  profile: profileSchema,
  job: z.string().trim().min(3).max(limits.job),
  role: z.string().trim().max(limits.role),
  note: z.string().trim().max(limits.note),
  options: optionsSchema,
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type KitRequest = z.infer<typeof kitRequestSchema>;

export type Engine = "ai" | "basic";
export type Kit = {
  id: string;
  createdAt: string;
  engine: Engine;
  /** True when a second reading compared the text with the facts. */
  reviewed: boolean;
  language: string;
  job: Job;
  jobText: string;
  note: string;
  match: Tailored["match"];
  resume: Resume | null;
  /** The words of the first draft. Only these are checked, because the rest was typed by the person. */
  drafted?: string;
  leftOut: { projects: number[]; certifications: number[] };
  suggestedSkills: string[];
  source: Profile;
  messages: Message[];
};
