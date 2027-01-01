import { z } from "zod";
import { limits, messageIds, messageSchema, profileSchema } from "@/lib/schema";
import { profileText } from "@/lib/profile";
import { generate } from "@/server/ai";
import { fail, receive } from "@/server/guard";
import { rewritePrompt } from "@/server/prompts";
import { fitLinkedIn } from "@/server/write";

const body = z.object({
  message: messageSchema.extend({ id: z.enum(messageIds) }),
  instruction: z.string().trim().min(2).max(300),
  profile: profileSchema,
  note: z.string().max(limits.note),
  job: z.string().max(limits.job),
});

export async function POST(req: Request) {
  const { data, error } = await receive(req, body, { name: "rewrite", burst: 12, perMinute: 6, maxBytes: 260_000 });
  if (error) return error;
  const { message, instruction, profile, note, job } = data;
  const source = `${profileText({ ...profile, phone: "", email: "", links: [] })}\n${note}`;
  const answer = await generate(
    "rewrite",
    { ...rewritePrompt({ message, instruction, source, job: job.slice(0, 5000) }), maxTokens: 2400, temperature: 0.4 },
    z.object({ subject: z.string().max(200).catch(message.subject), body: z.string().trim().min(10).max(6000) }),
    (v) => v.body.length > 10,
  );
  if (!answer) return fail(503, "The writing service is busy. Your text is unchanged. Try again in a minute.");
  return Response.json({
    message: {
      ...message,
      subject: answer.subject,
      body: message.id === "linkedin" ? fitLinkedIn(answer.body) : answer.body,
    },
  });
}
