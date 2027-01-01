import { kitRequestSchema } from "@/lib/schema";
import { basicMessages } from "@/server/basic";
import { receive } from "@/server/guard";
import { finish, writeMessages } from "@/server/write";

export async function POST(req: Request) {
  const { data, error } = await receive(req, kitRequestSchema, {
    name: "write",
    burst: 10,
    perMinute: 5,
    maxBytes: 260_000,
  });
  if (error) return error;
  const docs = [...new Set(data.options.docs)];
  const { messages: written, reviewed } = await writeMessages(data);
  const missing = docs.filter((d) => !written.some((m) => m.id === d));
  const basic = basicMessages(data, missing).map((m) => finish(m, data.profile));
  const messages = docs.flatMap((d) => written.find((m) => m.id === d) ?? basic.find((m) => m.id === d) ?? []);
  return Response.json({ messages, basic: missing, reviewed });
}
