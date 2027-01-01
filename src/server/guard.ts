import "server-only";
import type { z } from "zod";

type Bucket = { tokens: number; at: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 20_000;

/** Token bucket per visitor. In memory, so each server process counts on its own. */
export function take(key: string, burst: number, perMinute: number, now = Date.now()): boolean {
  const b = buckets.get(key) ?? { tokens: burst, at: now };
  b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  const ok = b.tokens >= 1;
  if (ok) b.tokens -= 1;
  buckets.delete(key);
  buckets.set(key, b);
  if (buckets.size > MAX_BUCKETS) buckets.delete(buckets.keys().next().value as string);
  return ok;
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });

function visitor(req: Request): string {
  // The address header is trusted only when the host sets it. See README.
  const header = process.env.CLIENT_IP_HEADER;
  return (header && req.headers.get(header)?.split(",")[0].trim()) || "local";
}

/** Checks origin, rate and size, then validates the body. Returns the data or a ready error response. */
export async function receive<S extends z.ZodType>(
  req: Request,
  schema: S,
  o: { name: string; burst: number; perMinute: number; maxBytes: number },
): Promise<{ data: z.infer<S>; error?: undefined } | { data?: undefined; error: Response }> {
  const from = req.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return { error: fail(403, "This request came from another website.") };
  if (!req.headers.get("content-type")?.startsWith("application/json")) return { error: fail(415, "Send JSON.") };
  if (!take(`${o.name}:${visitor(req)}`, o.burst, o.perMinute))
    return { error: fail(429, "That was a lot of requests. Wait a minute and try again.") };
  if (Number(req.headers.get("content-length")) > o.maxBytes)
    return { error: fail(413, "That is too large. Shorten it and try again.") };

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (req.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > o.maxBytes) return { error: fail(413, "That is too large. Shorten it and try again.") };
    chunks.push(chunk);
  }
  try {
    const parsed = schema.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (parsed.success) return { data: parsed.data };
  } catch {}
  return { error: fail(400, "Some details are missing or too long. Check them and try again.") };
}
