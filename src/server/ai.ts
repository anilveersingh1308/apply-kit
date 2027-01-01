import "server-only";
import { jsonrepair } from "jsonrepair";
import type { z } from "zod";

type Provider = "groq" | "gemini";
type Model = { provider: Provider; id: string };
export type Task = "read" | "tailor" | "write" | "review" | "rewrite" | "image";

const groq = (id: string): Model => ({ provider: "groq", id });
const gemini = (id: string): Model => ({ provider: "gemini", id });

/** Each task starts on a different Groq model because the free limit is counted per model. */
const chains: Record<Task, Model[]> = {
  read: [
    groq("openai/gpt-oss-20b"),
    groq("qwen/qwen3.8-27b"),
    groq("openai/gpt-oss-120b"),
    gemini("gemini-3.5-flash-lite"),
  ],
  tailor: [
    groq("qwen/qwen3.8-27b"),
    gemini("gemini-3.5-flash-lite"),
    groq("openai/gpt-oss-120b"),
    groq("openai/gpt-oss-20b"),
  ],
  write: [
    gemini("gemini-3.5-flash-lite"),
    groq("openai/gpt-oss-120b"),
    groq("qwen/qwen3.8-27b"),
    groq("openai/gpt-oss-20b"),
  ],
  review: [
    groq("openai/gpt-oss-20b"),
    groq("qwen/qwen3.8-27b"),
    groq("openai/gpt-oss-120b"),
    gemini("gemini-3.5-flash-lite"),
  ],
  rewrite: [groq("openai/gpt-oss-20b"), groq("qwen/qwen3.8-27b"), gemini("gemini-3.5-flash-lite")],
  image: [groq("qwen/qwen3.8-27b"), gemini("gemini-3.5-flash-lite")],
};

/** Providers retire models often, so a chain can be replaced from the environment: AI_MODELS_WRITE=groq:model-a,gemini:model-b */
function chain(task: Task): Model[] {
  const custom = (process.env[`AI_MODELS_${task.toUpperCase()}`] ?? "")
    .split(",")
    .map((s) => s.trim().match(/^(groq|gemini):(\S+)$/))
    .filter((m) => m !== null)
    .map((m) => ({ provider: m[1] as Provider, id: m[2] }));
  return custom.length ? custom : chains[task];
}

const GROQ_MINUTE_TOKENS = Number(process.env.GROQ_TOKENS_PER_MINUTE) || 8000;
const TIMEOUT_MS = 28_000;
const TOTAL_MS = 80_000;
const LONGEST_WAIT_MS = 35_000;
const restingUntil = new Map<string, number>();

function enabled(): Provider[] {
  // Gemini is off unless asked for: its free plan forbids personal information and lets reviewers read it.
  const wanted = (process.env.AI_PROVIDERS ?? "groq").split(",").map((s) => s.trim());
  return (["groq", "gemini"] as const).filter(
    (p) => wanted.includes(p) && (p === "groq" ? process.env.GROQ_API_KEY : process.env.GEMINI_API_KEY),
  );
}
export const aiReady = () => enabled().length > 0;

/** Rough and deliberately high: scripts other than Latin use more tokens per letter. */
export function estimateTokens(s: string): number {
  let wide = 0;
  for (const c of s) if (c.charCodeAt(0) > 0x24f) wide++;
  return Math.ceil((s.length - wide) / 3.6 + wide * 0.9);
}

class ProviderError extends Error {
  constructor(
    message: string,
    readonly restMs: number,
  ) {
    super(message);
  }
}

type Call = {
  system: string;
  user: string;
  image?: string;
  maxTokens: number;
  temperature: number;
  think?: "low" | "medium";
};

async function send(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    const wait = Number(res.headers.get("retry-after"));
    const rest =
      res.status === 429
        ? wait > 0
          ? wait * 1000
          : 60_000
        : res.status === 404
          ? 3_600_000
          : res.status >= 500
            ? 20_000
            : 0;
    throw new ProviderError(`http ${res.status}`, rest);
  }
  return res.json();
}

async function ask(model: Model, call: Call): Promise<string> {
  if (model.provider === "groq") {
    const room = GROQ_MINUTE_TOKENS - 100 - estimateTokens(call.system + call.user) - (call.image ? 1800 : 0);
    if (room < Math.min(call.maxTokens, 1800)) throw new ProviderError("too long for this plan", 0);
    const data = (await send(
      "https://api.groq.com/openai/v1/chat/completions",
      { authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      {
        model: model.id,
        messages: [
          { role: "system", content: call.system },
          {
            role: "user",
            content: call.image
              ? [
                  { type: "text", text: call.user },
                  { type: "image_url", image_url: { url: call.image } },
                ]
              : call.user,
          },
        ],
        // Strict JSON mode is left off on purpose: it rejects whole answers for slips that parseJson can repair.
        temperature: call.temperature,
        max_completion_tokens: Math.min(call.maxTokens, room),
        ...(model.id.includes("gpt-oss") ? { reasoning_effort: call.think ?? "low" } : {}),
        ...(model.id.includes("qwen") ? { reasoning_effort: call.think ?? "none" } : {}),
      },
    )) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? "";
  }
  const image = call.image?.match(/^data:([^;]+);base64,(.+)$/);
  const data = (await send(
    `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`,
    { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    {
      systemInstruction: { parts: [{ text: call.system }] },
      contents: [
        {
          role: "user",
          parts: [{ text: call.user }, ...(image ? [{ inlineData: { mimeType: image[1], data: image[2] } }] : [])],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: call.temperature,
        maxOutputTokens: Math.max(call.maxTokens, 8000),
      },
    },
  )) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  return (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("");
}

export function parseJson(raw: string): unknown {
  const body = raw
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/^\s*```(?:json)?|```\s*$/g, "")
    .trim();
  const start = body.search(/[{[]/);
  if (start < 0) throw new Error("no JSON in answer");
  return JSON.parse(jsonrepair(body.slice(start)));
}

/** Tries each model in turn and returns null when none can answer, so callers can fall back. */
export async function generate<S extends z.ZodType>(
  task: Task,
  call: Call,
  schema: S,
  accept: (value: z.infer<S>) => boolean,
  startAt = 0,
): Promise<z.infer<S> | null> {
  const on = enabled();
  const deadline = Date.now() + TOTAL_MS;
  const models = chain(task);
  for (let pass = 0; pass < 2; pass++) {
    for (const model of [...models.slice(startAt % models.length), ...models.slice(0, startAt % models.length)]) {
      if (!on.includes(model.provider)) continue;
      if ((restingUntil.get(model.id) ?? 0) > Date.now()) continue;
      if (Date.now() > deadline) break;
      try {
        const parsed = schema.safeParse(parseJson(await ask(model, call)));
        if (parsed.success && accept(parsed.data)) return parsed.data;
        console.warn(`[ai] ${task} ${model.id}: unusable answer`);
      } catch (e) {
        if (e instanceof ProviderError && e.restMs) restingUntil.set(model.id, Date.now() + e.restMs);
        // Only the kind of failure is logged, never what the person wrote.
        console.warn(
          `[ai] ${task} ${model.id}: ${e instanceof ProviderError ? e.message : e instanceof Error ? e.name : "error"}`,
        );
      }
    }
    // Everything is resting: a short wait beats a weaker result.
    const rest = Math.min(
      ...models.filter((m) => on.includes(m.provider)).map((m) => (restingUntil.get(m.id) ?? Infinity) - Date.now()),
    );
    if (pass || !(rest <= LONGEST_WAIT_MS) || Date.now() + rest > deadline) break;
    await new Promise((r) => setTimeout(r, Math.max(rest, 0) + 300));
  }
  return null;
}
