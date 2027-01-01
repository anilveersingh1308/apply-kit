import { kitRequestSchema, tailorSchema } from "@/lib/schema";
import { mergeResume } from "@/lib/profile";
import { generate } from "@/server/ai";
import { basicKit } from "@/server/basic";
import { receive } from "@/server/guard";
import { tailorPrompt } from "@/server/prompts";
import { reviewTailored } from "@/server/review";

export async function POST(req: Request) {
  const { data, error } = await receive(req, kitRequestSchema, {
    name: "tailor",
    burst: 8,
    perMinute: 4,
    maxBytes: 260_000,
  });
  if (error) return error;
  const draft = await generate(
    "tailor",
    { ...tailorPrompt(data), maxTokens: 4200, temperature: 0.3, think: "medium" },
    tailorSchema,
    (t) =>
      Boolean(t.resume.summary || t.resume.headline) &&
      t.resume.skills.length + t.resume.experience.length + t.resume.projects.length > 0,
  );
  if (!draft) {
    const { tailored, ...merged } = basicKit(data);
    return Response.json({
      engine: "basic",
      reviewed: false,
      language: "English",
      job: tailored.job,
      match: tailored.match,
      ...merged,
    });
  }
  const { tailored, reviewed } = await reviewTailored(data, draft);
  if (data.role) tailored.job.title ||= data.role;
  return Response.json({
    engine: "ai",
    reviewed,
    language: tailored.language,
    job: tailored.job,
    match: tailored.match,
    ...mergeResume(data.profile, tailored, data.note),
  });
}
