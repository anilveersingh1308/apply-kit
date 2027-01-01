import "server-only";
import { messagesSchema, type KitRequest, type Message, type MessageId, type Profile } from "@/lib/schema";
import { shortUrl } from "@/lib/profile";
import { generate } from "./ai";
import { writePrompt } from "./prompts";
import { reviewMessages } from "./review";

const signed: MessageId[] = ["email", "cover_letter", "follow_up_1", "follow_up_2", "thank_you"];

/** Contact lines come from the saved details, so they are always exact. */
export function addSignature(m: Message, p: Profile): Message {
  if (!signed.includes(m.id)) return m;
  const lines = [p.phone, p.email, ...p.links.slice(0, 1).map((l) => shortUrl(l.url))].filter(
    (x) => x && !m.body.includes(x),
  );
  const body = m.body.trimEnd();
  // The writer sometimes forgets the name under the sign-off.
  const named = !p.name || body.slice(-160).toLowerCase().includes(p.name.toLowerCase());
  return { ...m, body: [named ? body : `${body}\n\n${p.name}`, ...lines].join("\n") };
}

/** "Ms. Rao" becomes "Kavita Rao" unless the post or the note itself uses a title for that person. */
export function neutralTitles(value: string, known: string): string {
  const opened = /\b(?:sir|mr)\b/i.test(known) ? value : value.replace(/^Dear Sir,/, "Dear Sir or Madam,");
  return opened.replace(/\b(?:Mr|Ms|Mrs|Miss)\b\.?\s+(\p{Lu}[\p{L}'’-]+)/gu, (all, surname: string) => {
    if (
      new RegExp(
        `\\b(?:Mr|Ms|Mrs|Miss|Madam|Sir|Smt|Shri)\\b\\.?\\s+(?:\\p{Lu}[\\p{L}.'’-]*\\s+)*${surname}`,
        "u",
      ).test(known)
    )
      return all;
    const first = known.match(new RegExp(`(\\p{Lu}[\\p{L}'’-]+)\\s+${surname}(?!\\p{L})`, "u"))?.[1];
    return first ? `${first} ${surname}` : all;
  });
}

/** The limit is LinkedIn's own. A longer note is cut at a sentence so it can always be pasted. */
export function fitLinkedIn(body: string, max = 300): string {
  if (body.length <= max) return body;
  const cut = body.slice(0, max);
  const stop = Math.max(...[". ", "? ", "! ", ".\n", "?\n", "।"].map((s) => cut.lastIndexOf(s)));
  return stop > 80
    ? cut.slice(0, stop + 1)
    : `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : max - 1)}…`;
}

export const finish = (m: Message, p: Profile): Message =>
  addSignature({ ...m, body: m.id === "linkedin" ? fitLinkedIn(m.body) : m.body }, p);

export async function writeMessages(r: KitRequest): Promise<{ messages: Message[]; reviewed: boolean }> {
  const docs = [...new Set(r.options.docs)];
  const found = new Map<MessageId, Message>();
  // A second pass asks only for documents the first answer left out.
  for (let pass = 0; pass < 2 && found.size < docs.length; pass++) {
    const missing = docs.filter((d) => !found.has(d));
    const answer = await generate(
      "write",
      { ...writePrompt(r, missing), maxTokens: 700 + missing.length * 520, temperature: 0.35, think: "medium" },
      messagesSchema,
      (v) => v.messages.some((m) => missing.includes(m.id) && m.body.length > 20),
    );
    if (!answer) break;
    for (const m of answer.messages) if (missing.includes(m.id) && m.body.length > 20) found.set(m.id, m);
  }
  const { messages, reviewed } = await reviewMessages(
    r,
    docs.flatMap((d) => found.get(d) ?? []),
  );
  const known = `${r.job}\n${r.note}`;
  return { messages: messages.map((m) => finish({ ...m, body: neutralTitles(m.body, known) }, r.profile)), reviewed };
}
