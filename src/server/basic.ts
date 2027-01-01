import "server-only";
import type { Job, KitRequest, Message, MessageId, Profile, Tailored } from "@/lib/schema";
import { emptyJob, emptyProfile, mergeResume, profileText } from "@/lib/profile";

/** Rule-based English fallback for when no writing service can answer. It only rearranges what the person wrote. */

const headings: [Section, RegExp][] = [
  ["summary", /^(professional |career |personal )?(summary|profile|objective|about( me)?)$/i],
  [
    "experience",
    /^(work |professional |relevant )?(experience|employment|work history|employment history|internships?|career history)$/i,
  ],
  ["projects", /^(academic |personal |key )?projects?$/i],
  ["education", /^(education|academics?|qualifications?|educational qualifications?|academic background)$/i],
  ["skills", /^((technical|key|core|professional|soft) )?(skills|competenc(y|ies)|expertise)( summary)?$/i],
  [
    "certifications",
    /^(training|courses?|certifications?|certificates|licen[cs]es)( (and|&) (training|courses?|certifications?|certificates|licen[cs]es))?$/i,
  ],
  [
    "extras",
    /^(additional information|languages?|awards?|achievements?|hobbies|interests|volunteer(ing)?( experience)?|publications|references|strengths)$/i,
  ],
];
type Section = "summary" | "experience" | "projects" | "education" | "skills" | "certifications" | "extras";
const bullet = /^\s*[•●▪◦‣*\-–]\s+/;
const month = "(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.? )?";
const range = new RegExp(
  `(${month}(?:19|20)\\d{2})\\s*(?:[-–—]|to)\\s*(${month}(?:19|20)\\d{2}|present|current|now|till date)`,
  "i",
);

export function basicRead(raw: string): Profile {
  const p: Profile = structuredClone(emptyProfile);
  p.language = "English";
  const lines = raw
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  p.email = raw.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/)?.[0] ?? "";
  p.phone = raw.match(/(?:\+\d[\d ()-]{8,16}\d|\b\d{10}\b|\b\d{5} \d{5}\b)/)?.[0] ?? "";
  for (const m of raw.matchAll(/(?:https?:\/\/)?(?:www\.)?(linkedin\.com\/in|github\.com)\/[\w-]+/gi))
    if (p.links.length < 4) p.links.push({ label: /linkedin/i.test(m[1]) ? "LinkedIn" : "GitHub", url: m[0] });
  const first = lines
    .slice(0, 5)
    .find((l) => /^[\p{L}\p{M} .'’-]{3,60}$/u.test(l) && !headings.some(([, r]) => r.test(l)));
  p.name = first ?? "";

  let at: Section | "top" = "top";
  let title = "";
  const loose: string[] = [];
  for (const line of lines) {
    const clean = line.replace(/[:\s]+$/, "");
    const next = clean.length < 45 ? headings.find(([, r]) => r.test(clean)) : undefined;
    if (next) {
      at = next[0];
      title = clean;
      continue;
    }
    const isBullet = bullet.test(line);
    const body = line.replace(bullet, "").trim();
    const years = body.match(range);
    const bare = (years ? body.replace(years[0], "") : body).replace(/[\s|,–-]+$/, "").trim();
    if (at === "top") {
      if (line !== first && !line.includes("@") && !/linkedin|github|\d{8,}/i.test(line)) loose.push(line);
    } else if (at === "summary") p.summary = `${p.summary} ${body}`.trim();
    else if (at === "skills") {
      const [group, rest] = body.includes(":")
        ? [body.split(":")[0], body.slice(body.indexOf(":") + 1)]
        : ["Skills", body];
      const items = rest
        .split(/[,;|•]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const same = p.skills.find((s) => s.group === group);
      if (same) same.items.push(...items);
      else p.skills.push({ group, items });
    } else if (at === "education")
      p.education.push({
        degree: bare.split(/[|,]/)[0].trim(),
        school: bare.split(/[|,]/).slice(1).join(",").trim(),
        location: "",
        start: years?.[1] ?? "",
        end: years?.[2] ?? "",
        score: "",
      });
    else if (at === "certifications") p.certifications.push({ name: body, issuer: "", date: "" });
    else if (at === "extras") {
      const group = p.extras.find((e) => e.heading === title);
      if (group) group.items.push(body);
      else p.extras.push({ heading: title, items: [body] });
    } else {
      const target = at === "experience" ? p.experience : p.projects;
      const last = target.at(-1);
      if (isBullet && last) last.bullets.push(body);
      else if (last?.bullets.length && /^[a-z(]/.test(body)) last.bullets[last.bullets.length - 1] += ` ${body}`;
      else if (at === "experience") {
        const [role, ...org] = bare.split(/\s+(?:at|@)\s+|[|,–]/);
        p.experience.push({
          title: role.trim(),
          org: org.join(",").trim(),
          location: "",
          start: years?.[1] ?? "",
          end: years?.[2] ?? "",
          bullets: [],
        });
      } else p.projects.push({ name: bare, url: "", tech: "", bullets: [] });
    }
  }
  if (at === "top") p.summary = loose.join(" ").slice(0, 1200);
  else if (loose[0] && loose[0].length < 90) p.headline = loose[0];
  return p;
}

export function basicJob(post: string, role: string): Job {
  const line = (r: RegExp) =>
    post
      .match(r)?.[1]
      ?.trim()
      .replace(/[.,;:]+$/, "") ?? "";
  const lines = post
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return {
    ...emptyJob,
    title:
      role ||
      line(/(?:job title|position|role|designation|post)\s*[:–-]\s*([^\n|]{3,80})/i) ||
      line(
        /(?:hiring|looking for|vacancy for|position of|role of|post of|opening for)\s+(?:an?\s+)?([A-Z][\w/&+ -]{2,60}?)(?=\s+(?:at|in|to|for|with|who)\b|[.,\n(]|$)/,
      ) ||
      (lines[0]?.length < 70 ? lines[0] : "") ||
      "",
    company:
      line(/(?:company|organi[sz]ation|employer|hospital|school)\s*[:–-]\s*([^\n|]{2,80})/i) ||
      line(/\b(?:at|join|with)\s+((?:[A-Z][\w&.'’-]*\s?){1,6})/),
    contactEmail: post.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/)?.[0] ?? "",
  };
}

const stop = new Set(
  "about above after also and any are been being both but can candidate each for from good have having into job must our over role should skills some such than that the their them then these they this those through under very was were what when where which while will with work working would years year you your experience required".split(
    " ",
  ),
);
const words = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[\p{L}\p{N}+#.]{3,}/gu) ?? [])
      .map((w) => w.replace(/\.+$/, ""))
      .filter((w) => !stop.has(w)),
  );

export function basicTailor(r: KitRequest): Tailored {
  const post = words(r.job);
  const score = (s: string) => [...words(s)].filter((w) => post.has(w)).length;
  const rank = <T>(items: T[], textOf: (x: T) => string) =>
    items.map((x, i) => ({ x, i, n: score(textOf(x)) })).sort((a, b) => b.n - a.n || a.i - b.i);
  const job = basicJob(r.job, r.role);
  const p = r.profile;
  const have = words(profileText(p) + " " + r.note);
  const strong = rank(
    p.skills.flatMap((s) => s.items),
    (x) => x,
  )
    .filter((s) => s.n)
    .slice(0, 5);
  return {
    language: "English",
    job,
    match: {
      strong: strong.map((s) => ({ need: s.x, proof: "Listed in your skills and named in the job post." })),
      gaps: [...post]
        .filter((w) => w.length > 6 && !have.has(w))
        .slice(0, 4)
        .map((w) => ({ need: w, tip: "The post uses this word. Add it only if it is true for you." })),
    },
    resume: {
      headline: job.title || p.headline,
      summary: p.summary,
      skills: rank(p.skills, (s) => s.items.join(" ")).map(({ x }) => ({
        group: x.group,
        items: rank(x.items, (i) => i).map((y) => y.x),
      })),
      experience: [],
      projects: rank(p.projects, (x) => JSON.stringify(x)).map(({ x, i }) => ({ i, name: x.name, bullets: x.bullets })),
      education: [],
      extras: [],
      certifications: rank(p.certifications, (x) => x.name).map((x) => x.i),
      fromNote: { certifications: [], extras: [] },
      order: p.experience.length ? ["summary", "experience", "skills"] : ["summary", "skills", "projects", "education"],
      headings: {},
    },
  };
}

export function basicMessages(r: KitRequest, docs: MessageId[]): Message[] {
  const job = basicJob(r.job, r.role);
  const p = r.profile;
  const role = job.title || "the advertised role";
  const at = job.company ? ` at ${job.company}` : "";
  const me = p.name || "";
  const latest = p.experience[0];
  const study = p.education[0];
  const background = latest?.title
    ? `My most recent work is ${latest.title}${latest.org ? ` at ${latest.org}` : ""}.`
    : study?.degree
      ? `I studied ${study.degree}${study.school ? ` at ${study.school}` : ""}.`
      : "";
  const top = basicTailor(r)
    .resume.skills.flatMap((s) => s.items)
    .slice(0, 5);
  const skills = top.length ? `The skills I would bring include ${top.join(", ")}.` : "";
  const paragraphs = (...xs: string[]) => xs.filter(Boolean).join("\n\n");
  const sign = `Yours sincerely,\n${me}`.trim();
  const subject = `Application for ${role}${me ? ` – ${me}` : ""}`;
  const all: Record<MessageId, [string, string]> = {
    email: [
      subject,
      paragraphs(
        "Dear Hiring Manager,",
        `I would like to apply for ${role}${at}. ${background}`.trim(),
        skills,
        "My resume is attached. Could we speak for ten minutes, at a time that suits you?",
        sign,
      ),
    ],
    cover_letter: [
      "",
      paragraphs(
        "Dear Hiring Manager,",
        `Please accept this letter with my application for ${role}${at}.`,
        `${background} ${p.summary}`.trim(),
        skills,
        "I would welcome the chance to discuss how I can help your team. Thank you for reading my application.",
        sign,
      ),
    ],
    follow_up_1: [
      `Re: ${subject}`,
      paragraphs(
        "Dear Hiring Manager,",
        `I am following up on my application for ${role}. I remain interested and would be glad to send anything else you need.`,
        "Would a short call this week be possible?",
        sign,
      ),
    ],
    follow_up_2: [
      `Re: ${subject}`,
      paragraphs(
        "Dear Hiring Manager,",
        `This is my last note about ${role}. If the position is filled, a one-line reply is enough. Otherwise I would still be glad to talk.`,
        sign,
      ),
    ],
    whatsapp: [
      "",
      `Hello, ${me ? `this is ${me}. ` : ""}I have applied for ${role}${at}. ${background} May I ask if the position is still open?`,
    ],
    linkedin: ["", `Hello, I am applying for ${role}${at} and would be glad to connect. ${me}`.trim().slice(0, 280)],
    referral: [
      "",
      paragraphs(
        "Hello,",
        `I hope you don't mind a short message. I am applying for ${role}${at}. ${background}`,
        "Would you be willing to share any advice, or tell me the right person to contact?",
        `Thank you,\n${me}`,
      ),
    ],
    thank_you: [
      `Thank you – ${role}`,
      paragraphs(
        "Dear Hiring Manager,",
        `Thank you for taking the time to speak with me about ${role} today. I remain very interested in the position.`,
        "Please let me know if you need anything else from me.",
        sign,
      ),
    ],
    interview: [
      "",
      paragraphs(
        `1. Tell us about yourself.\n${background} ${p.summary}`.trim(),
        `2. Why do you want this role?\nPrepare two reasons that come from the job post.`,
        `3. Which of your skills matter most here?\n${skills || "Prepare one example for each skill in the post."}`,
        "4. Tell us about a problem you solved.\nPrepare one real example: the situation, what you did, and the result.",
        "5. What would you need to learn?\nChoose one real gap and say how you are closing it.",
        "6. When can you start?\nPrepare a clear date.",
      ),
    ],
  };
  return docs.map((id) => ({ id, subject: all[id][0], body: all[id][1] }));
}

export const basicKit = (r: KitRequest) => {
  const t = basicTailor(r);
  return { tailored: t, ...mergeResume(r.profile, t, r.note) };
};
