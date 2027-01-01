import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { defaultOptions, documentName } from "@/lib/options";
import { checkKit } from "@/lib/facts";
import { kitRequestSchema } from "@/lib/schema";
import { POST as read } from "@/app/api/read/route";
import { POST as tailor } from "@/app/api/tailor/route";
import { POST as write } from "@/app/api/write/route";
import { people } from "./people";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const [k, ...v] = line.split("=");
  if (k && v.length && process.env[k] === undefined) process.env[k] = v.join("=");
}
const post = async (fn: (r: Request) => Promise<Response>, body: unknown) => {
  const at = Date.now();
  const res = await fn(
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  const json = await res.json();
  expect(res.status, JSON.stringify(json)).toBe(200);
  return { ...json, ms: Date.now() - at };
};

const only = process.env.LIVE_AI;
for (const person of people.filter((p) => only === "all" || only === p.id))
  it(person.id, { timeout: 180_000 }, async () => {
    const r = await post(read, { text: person.text });
    const request = kitRequestSchema.parse({
      profile: r.profile,
      job: person.job,
      role: person.role,
      note: person.note,
      today: "2026-12-31",
      options: {
        ...defaultOptions,
        language: person.language,
        docs: ["email", "cover_letter", "follow_up_1", "follow_up_2", "whatsapp", "linkedin", "interview"],
      },
    });
    const [t, w] = await Promise.all([post(tailor, request), post(write, request)]);
    const checks = checkKit(
      {
        resume: t.resume,
        messages: w.messages,
        source: r.profile,
        jobText: person.job,
        note: person.note,
        createdAt: "2026-12-31",
      },
      documentName,
    );
    mkdirSync(".local", { recursive: true });
    const out = [
      `read ${r.engine} ${r.ms}ms | tailor ${t.engine} ${t.ms}ms | write ${w.ms}ms, basic: ${w.basic}`,
      JSON.stringify(t.job),
      JSON.stringify(t.match, null, 1),
      JSON.stringify({ ...t.resume, leftOut: t.leftOut }, null, 1),
      ...w.messages.map(
        (m: { id: string; subject: string; body: string }) =>
          `\n##### ${m.id} (${m.body.length})\nSubject: ${m.subject}\n${m.body}`,
      ),
      `\nCHECKS ${JSON.stringify(checks, null, 1)}\nSUGGESTED SKILLS ${JSON.stringify(t.suggestedSkills)} reviewed ${t.reviewed} ${w.reviewed}`,
    ].join("\n");
    writeFileSync(`.local/${person.id}.txt`, out);
    expect(t.engine).toBe("ai");
  });
