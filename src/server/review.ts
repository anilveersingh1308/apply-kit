import "server-only";
import { reviewSchema, type KitRequest, type Message, type Tailored } from "@/lib/schema";
import { applyEdits } from "@/lib/facts";
import { generate } from "./ai";
import { reviewPrompt, slim } from "./prompts";

const facts = (r: KitRequest) => `${JSON.stringify(slim(r.profile, false))}\nNOTE: ${r.note || "none"}`;

async function findEdits(r: KitRequest, texts: { id: string; text: string }[], startAt = 0) {
  const answer = await generate(
    "review",
    {
      ...reviewPrompt(
        texts.filter((t) => t.text),
        facts(r),
        r.job.slice(0, 3000),
      ),
      maxTokens: 3200,
      temperature: 0,
      think: "medium",
    },
    reviewSchema,
    () => true,
    startAt,
  );
  return answer?.edits ?? null;
}

/** Returns the corrected documents, and whether the second reading really happened. */
export async function reviewMessages(
  r: KitRequest,
  messages: Message[],
): Promise<{ messages: Message[]; reviewed: boolean }> {
  if (!messages.length) return { messages, reviewed: false };
  // Long documents get a reading of their own, because attention spreads thin over many texts.
  const long = messages.filter((m) => m.id === "interview" || m.id === "cover_letter");
  const groups = [messages.filter((m) => !long.includes(m)), long].filter((g) => g.length);
  const read = await Promise.all(
    groups.map((g, i) =>
      findEdits(
        r,
        g.map((m) => ({ id: m.id, text: `${m.subject}\n${m.body}`.trim() })),
        i,
      ),
    ),
  );
  if (read.every((e) => !e)) return { messages, reviewed: false };
  const edits = read.flatMap((e) => e ?? []);
  return {
    reviewed: read.every((e) => e !== null),
    messages: messages.map((m) => {
      const mine = edits.filter((e) => e.id === m.id);
      const body = applyEdits(m.body, mine);
      return {
        ...m,
        subject: applyEdits(m.subject, mine) || m.subject,
        body: body.length > m.body.length * 0.4 ? body : m.body,
      };
    }),
  };
}

export async function reviewTailored(r: KitRequest, t: Tailored): Promise<{ tailored: Tailored; reviewed: boolean }> {
  const texts = [
    { id: "summary", text: t.resume.summary },
    ...t.resume.experience.map((e) => ({ id: `experience.${e.i}`, text: e.bullets.join("\n") })),
    ...t.resume.projects.map((e) => ({ id: `projects.${e.i}`, text: e.bullets.join("\n") })),
    { id: "strong", text: t.match.strong.map((s) => s.proof).join("\n") },
  ];
  const edits = await findEdits(r, texts);
  if (!edits) return { tailored: t, reviewed: false };
  const fix = (id: string, value: string) =>
    applyEdits(
      value,
      edits.filter((e) => e.id === id),
    );
  const fixAll = (section: string, i: number, bullets: string[]) =>
    bullets.map((b) => fix(`${section}.${i}`, b)).filter(Boolean);
  return {
    reviewed: true,
    tailored: {
      ...t,
      match: {
        ...t.match,
        strong: t.match.strong.map((s) => ({ ...s, proof: fix("strong", s.proof) })).filter((s) => s.proof),
      },
      resume: {
        ...t.resume,
        summary: fix("summary", t.resume.summary),
        experience: t.resume.experience.map((e) => ({ ...e, bullets: fixAll("experience", e.i, e.bullets) })),
        projects: t.resume.projects.map((e) => ({ ...e, bullets: fixAll("projects", e.i, e.bullets) })),
      },
    },
  };
}
