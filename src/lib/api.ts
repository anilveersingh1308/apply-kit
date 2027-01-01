import type { Engine, FileRule, Job, KitRequest, Message, Profile, Resume, Tailored } from "./schema";

export class ApiError extends Error {}

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("No connection. Check your internet and try again.");
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new ApiError(data?.error ?? "Something went wrong on our side. Try again.");
  return data;
}

export type TailorAnswer = {
  engine: Engine;
  reviewed: boolean;
  language: string;
  job: Job;
  match: Tailored["match"];
  resume: Resume;
  leftOut: { projects: number[]; certifications: number[] };
  suggestedSkills: string[];
};
export type WriteAnswer = { messages: Message[]; basic: string[]; reviewed: boolean };

export const api = {
  read: (text: string, signal?: AbortSignal) => post<{ profile: Profile; engine: Engine }>("read", { text }, signal),
  tailor: (r: KitRequest, signal?: AbortSignal) => post<TailorAnswer>("tailor", r, signal),
  write: (r: KitRequest, signal?: AbortSignal) => post<WriteAnswer>("write", r, signal),
  rewrite: (r: { message: Message; instruction: string; profile: Profile; note: string; job: string }) =>
    post<{ message: Message }>("rewrite", r),
  jobLink: (url: string) => post<{ text: string }>("job-link", { url }),
  rules: (text: string) => post<{ files: FileRule[] }>("rules", { text }),
  image: (image: string) => post<{ text: string }>("image", { image }),
};
