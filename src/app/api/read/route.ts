import { z } from "zod";
import { limits } from "@/lib/schema";
import { tidyName } from "@/lib/profile";
import { basicRead } from "@/server/basic";
import { receive } from "@/server/guard";
import { readProfile } from "@/server/read";

const body = z.object({ text: z.string().trim().min(20).max(limits.resumeText) });

export async function POST(req: Request) {
  const { data, error } = await receive(req, body, { name: "read", burst: 8, perMinute: 4, maxBytes: 120_000 });
  if (error) return error;
  const found = await readProfile(data.text);
  const profile = found ?? basicRead(data.text);
  return Response.json({ profile: { ...profile, name: tidyName(profile.name) }, engine: found ? "ai" : "basic" });
}
