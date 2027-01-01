import { z } from "zod";
import { limits } from "@/lib/schema";
import { fail, receive } from "@/server/guard";
import { LinkError, openJobLink } from "@/server/job-link";

export async function POST(req: Request) {
  const { data, error } = await receive(req, z.object({ url: z.string().trim().min(4).max(2000) }), {
    name: "link",
    burst: 6,
    perMinute: 6,
    maxBytes: 8_000,
  });
  if (error) return error;
  try {
    return Response.json({ text: (await openJobLink(data.url)).slice(0, limits.job) });
  } catch (e) {
    return fail(
      422,
      e instanceof LinkError ? e.message : "That page didn't open. Copy the job post's text and paste it instead.",
    );
  }
}
