import { z } from "zod";
import { generate } from "@/server/ai";
import { fail, receive } from "@/server/guard";
import { imagePrompt } from "@/server/prompts";

const body = z.object({
  image: z
    .string()
    .max(3_000_000)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
});

export async function POST(req: Request) {
  const { data, error } = await receive(req, body, { name: "image", burst: 6, perMinute: 4, maxBytes: 3_100_000 });
  if (error) return error;
  const answer = await generate(
    "image",
    { ...imagePrompt, image: data.image, maxTokens: 3000, temperature: 0 },
    z.object({ text: z.string().max(40_000) }),
    () => true,
  );
  if (!answer) return fail(503, "The picture reader is busy. Paste the text instead, or try again in a minute.");
  if (answer.text.trim().length < 20)
    return fail(422, "No readable text was found in that picture. Try a clearer one, or paste the text.");
  return Response.json({ text: answer.text.trim() });
}
