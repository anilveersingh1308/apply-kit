import type { Edit, Message, Profile, Resume } from "./schema";
import { duration } from "./duration";
import { profileText } from "./profile";
import { printable } from "./resume";

export type Check = { where: string; value: string; reason: string };

const digits = (s: string) =>
  s
    .replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F]/g, (d) => {
      const c = d.codePointAt(0) ?? 0;
      return String(c - (c >= 0x966 ? 0x966 : c >= 0x6f0 ? 0x6f0 : 0x660));
    })
    .replace(/(\d)[,\u00A0 ](?=\d{2,3}\b)/g, "$1");

const numbersIn = (s: string) => new Set([...digits(s).matchAll(/\d+(?:\.\d+)?/g)].map((m) => String(Number(m[0]))));
const filler = new Set(
  "and or of in the for with to a an on using use basic basics fundamental fundamentals skill skills knowledge experience management general work working good strong practical ability tools software systems person people team leading new daily".split(
    " ",
  ),
);
const stem = (w: string) =>
  w.length > 5
    ? w.replace(/(?:ations?|ings?|ments?|ers?|ed|es|s|ing|al|ity|y|e)$/, "").slice(0, 7)
    : w.replace(/s$/, "");
const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .match(/[\p{L}\p{M}\p{N}+#]+/gu) ?? [];

/** True when every meaningful word of a claim also appears in the evidence, allowing for word endings. */
export function supported(claim: string, evidence: string): boolean {
  const have = new Set(wordsOf(evidence).map(stem));
  const joined = wordsOf(evidence).join("");
  const need = wordsOf(claim).filter((w) => !filler.has(w));
  return need.length > 0 && need.every((w) => have.has(stem(w)) || (w.length > 3 && joined.includes(w)));
}

/** A cut or change is safe only on whole sentences or lines. Anything else could leave half a sentence behind. */
function wholeSentence(text: string, find: string, replace: string): boolean {
  const at = text.indexOf(find);
  const before = text.slice(0, at);
  const next = text.slice(at + find.length);
  const starts = /(^|\n\s*(?:[-•]\s*|\d+\.\s*)?|[.!?।。]["”’]?\s+)$/.test(before) || /^[-•\n]/.test(find);
  const ends = /[.!?।。]["”’]?\s*$/.test(find) || /^\s*(\n|$)/.test(next);
  if (starts && ends) return true;
  if (starts || ends) return false;
  // A few changed words in the middle of a sentence are fine when something true takes their place.
  return Boolean(replace) && /^\p{Lu}/u.test(find) === /^\p{Lu}/u.test(replace) && !/[.!?]\s*$/.test(find + replace);
}

/** Applies a reviewer's corrections. A correction counts only if its text is really there. */
export function applyEdits(value: string, edits: Pick<Edit, "find" | "replace">[]): string {
  let out = value;
  for (const e of edits)
    if (e.find.length > 3 && out.includes(e.find) && wholeSentence(out, e.find, e.replace))
      out = out.replace(e.find, () => e.replace);
  return out
    .split("\n")
    .map((l) =>
      l
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\s*[,;:–-]\s*([.!?])(?=\s|$)/g, "$1")
        .replace(/\s+([.,;!?])(?=\s|$)/g, "$1")
        .trim(),
    )
    .filter((l) => !/^\s*[-•]\s*$/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Flags claims in the new text that the person never gave us. It cannot judge wording, only traceable facts. */
export function checkText(where: string, value: string, source: string): Check[] {
  const out: Check[] = [];
  const known = numbersIn(source);
  const clean = digits(value).replace(/https?:\/\/\S+|\S+@\S+/g, " ");
  const claims = clean.matchAll(
    /(?:[₹$€£]\s?)?(\d+(?:\.\d+)?)(\s?(?:%|\+|x\b|k\b|lakh|crore|million|billion|years?|yrs?|months?|customers|clients|students|people|users|patients))?/gi,
  );
  for (const m of claims) {
    const n = Number(m[1]);
    const strong = Boolean(m[2]) || /^[₹$€£]/.test(m[0]);
    if ((strong || n > 31) && !known.has(String(n)))
      out.push({ where, value: m[0].trim(), reason: "This number isn't in your details or the job post." });
  }
  const lower = source.toLowerCase();
  for (const m of value.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g))
    if (!lower.includes(m[0].toLowerCase()))
      out.push({ where, value: m[0], reason: "This email address isn't in your details or the job post." });
  for (const m of value.matchAll(/(?:https?:\/\/|www\.)[^\s)>\]]+/g)) {
    const host = m[0]
      .replace(/^https?:\/\/(www\.)?|^www\./, "")
      .split(/[/?#]/)[0]
      .toLowerCase();
    if (!lower.includes(host))
      out.push({ where, value: m[0], reason: "This web address isn't in your details or the job post." });
  }
  for (const m of value.matchAll(
    /\[[^\]\n]{2,60}\]|\{\{?[^}\n]{2,60}\}?\}|<(?:your|insert|company|name)[^>\n]{0,40}>/gi,
  ))
    out.push({ where, value: m[0], reason: "Fill in this blank or remove it." });
  const seen = new Set<string>();
  return out.filter((c) => !seen.has(c.value) && seen.add(c.value));
}

const claimVerbs =
  /\bI(?:'ve| have| had| also| then| successfully| personally| regularly)*\s+(managed|led|headed|supervised|monitored|tracked|optimi[sz]ed|increased|reduced|promoted|launched|coordinated|organi[sz]ed|trained|taught|mentored|analy[sz]ed|negotiated|achieved|improved|implemented|won|earned|published|grew|doubled|saved|ran|handled|oversaw)\b/i;

const resultVerbs =
  /\b(?:that|which|and|this|it|work)\s+(?:has |have |greatly |significantly |directly )*(increased|improved|boosted|reduced|doubled|attracted|raised|grew|saved)\b/i;
const courseTopics =
  /\b(?:course|training|certification|certificate|programme|program)\b[^.!?\n]*\b(cover(?:ed|ing)|taught|where i learned|gave me|included)\b/i;

/** Different words for the same true fact. */
const sameMeaning = [
  "led lead leads leading head headed manage managed manager supervise supervised supervisor oversaw oversee run ran running charge",
  "reduce reduced cut cuts lower lowered decreased decrease saved save",
  "increase increased grew grow raised raise boosted improved improve doubled",
  "train trained teach taught mentor mentored coached guide guided onboard",
  "organize organized organise organised coordinate coordinated plan planned arranged schedule rota",
  "monitor monitored track tracked record recorded check checked count",
  "handle handled deal dealt look managed responsible",
  "analyze analyzed analyse analysed analysis report reports dashboard dashboards",
  "implement implemented built build set introduced install installed develop developed",
  "won win award awarded prize earned completed received",
].map((g) => new Set(g.split(" ")));

/** Flags "I led…" style sentences whose verb has no trace in the person's own facts. English only. */
export function checkClaims(where: string, value: string, own: string): Check[] {
  const words = new Set(wordsOf(own));
  const have = new Set([...words].map(stem));
  const known = (verb: string) =>
    have.has(stem(verb)) || sameMeaning.some((g) => g.has(verb) && [...g].some((w) => words.has(w)));
  return (value.match(/[^.!?\n]+[.!?]?/g) ?? []).flatMap((sentence) => {
    const verb = [claimVerbs, resultVerbs, courseTopics].map((r) => sentence.match(r)?.[1].toLowerCase()).find(Boolean);
    return verb && !known(verb)
      ? [
          {
            where,
            value: sentence.trim(),
            reason: "Keep this only if it is true. We couldn't find it in your details.",
          },
        ]
      : [];
  });
}

export function checkKit(
  kit: {
    resume: Resume | null;
    drafted?: string;
    messages: Message[];
    source: Profile;
    jobText: string;
    note: string;
    createdAt: string;
  },
  name: (id: string) => string,
): Check[] {
  const year = new Date(kit.createdAt).getFullYear();
  const spans = kit.source.experience.map((e) => duration(e.start, e.end, new Date(kit.createdAt)));
  const total = spans.reduce(
    (n, s) => n + (parseFloat(s.replace("about ", "")) || 0) * (s.includes("year") ? 1 : 0),
    0,
  );
  const sums = [
    ...spans,
    ...spans.map((s) => Math.floor(parseFloat(s.replace("about ", "")) || 0)),
    total,
    Math.floor(total),
  ].join(" ");
  const source = [profileText(kit.source), kit.jobText, kit.note, sums, year, year + 1].join("\n");
  const own = [profileText(kit.source), kit.note, sums, year].join("\n");
  const out: Check[] = [];
  if (kit.resume) {
    // The resume is checked against the person's own facts only: a number from the job post is not their achievement.
    out.push(
      ...checkText("Resume", profileText(printable(kit.resume).profile), own)
        .filter((c) => !kit.drafted || kit.drafted.includes(c.value))
        .map((c) => ({ ...c, reason: c.reason.replace(" or the job post", "") })),
    );
  }
  for (const m of kit.messages) {
    if (m.id !== "interview") out.push(...checkText(name(m.id), `${m.subject}\n${m.body}`, source));
    out.push(...checkClaims(name(m.id), m.body, own));
  }
  return out;
}
