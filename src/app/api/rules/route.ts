import { z } from "zod";
import { rulesSchema } from "@/lib/schema";
import { generate } from "@/server/ai";
import { fail, receive } from "@/server/guard";
import { rulesPrompt } from "@/server/prompts";
import { onlyWritten } from "@/server/rules";

export async function POST(req: Request) {
  const { data, error } = await receive(req, z.object({ text: z.string().trim().min(15).max(8000) }), {
    name: "rules",
    burst: 6,
    perMinute: 4,
    maxBytes: 40_000,
  });
  if (error) return error;
  const answer = await generate(
    "read",
    { ...rulesPrompt, user: `<RULES>\n${data.text}\n</RULES>`, maxTokens: 2600, temperature: 0 },
    rulesSchema,
    () => true,
  );
  if (!answer) return fail(503, "The reading service is busy. Type the sizes instead, or try again in a minute.");
  const files = onlyWritten(answer.files, data.text);
  if (!files.length)
    return fail(422, "No file sizes were found in that text. Paste the part with KB, cm or pixels, or type the sizes.");
  return Response.json({ files });
}
