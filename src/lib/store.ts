import { useSyncExternalStore } from "react";
import { z } from "zod";
import { defaultOptions } from "./options";
import { jobSchema, messageSchema, optionsSchema, profileSchema, resumeSchema, matchSchema, type Kit } from "./schema";

/** Everything the person enters stays in this browser. There is no account and no database. */
const KEY = "applykit.v1";
const MAX_KITS = 30;

const kitSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  engine: z.enum(["ai", "basic"]),
  reviewed: z.boolean(),
  language: z.string(),
  job: jobSchema,
  jobText: z.string(),
  note: z.string(),
  match: matchSchema,
  resume: resumeSchema.nullable(),
  drafted: z.string().optional(),
  leftOut: z.object({ projects: z.array(z.number()), certifications: z.array(z.number()) }),
  suggestedSkills: z.array(z.string()),
  source: profileSchema,
  messages: z.array(messageSchema),
}) satisfies z.ZodType<Kit>;

const savedSchema = z.object({
  // Null is tested first, because the profile schema turns anything missing into an empty profile.
  profile: z.preprocess((v) => v ?? null, z.union([z.null(), profileSchema])),
  profileFrom: z.string().catch(""),
  off: z.array(z.string()).catch([]),
  options: optionsSchema.catch(defaultOptions),
  look: z
    .object({ style: z.enum(["classic", "modern", "plain"]), paper: z.enum(["A4", "LETTER"]) })
    .catch({ style: "classic", paper: "A4" }),
  kits: z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((k) => kitSchema.safeParse(k).success) : []),
    z.array(kitSchema),
  ),
});
export type Saved = z.infer<typeof savedSchema>;

const empty: Saved = savedSchema.parse({});
let state: Saved | null = null;
const listeners = new Set<() => void>();

function load(): Saved {
  if (state) return state;
  try {
    state = savedSchema.parse(JSON.parse(localStorage.getItem(KEY) ?? "{}"));
  } catch {
    state = empty;
  }
  return state;
}

/** Returns false when the browser could not keep the data, for example in a full or private window. */
export function save(change: Partial<Saved>): boolean {
  state = { ...load(), ...change };
  state.kits = state.kits.slice(0, MAX_KITS);
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function eraseAll() {
  state = empty;
  histories.clear();
  try {
    localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export const saveKit = (kit: Kit) => save({ kits: [kit, ...load().kits.filter((k) => k.id !== kit.id)] });
export function deleteKit(id: string) {
  histories.delete(id);
  save({ kits: load().kits.filter((k) => k.id !== id) });
}

type History = { back: Kit[]; next: Kit[]; tag: string; began: number; at: number };
const fresh: History = { back: [], next: [], tag: "", began: 0, at: 0 };
/** Kept in memory only, so undo works until the page is closed. */
const histories = new Map<string, History>();
const MOST_STEPS = 200;

const inPlace = (kit: Kit) => save({ kits: load().kits.map((k) => (k.id === kit.id ? kit : k)) });

/**
 * Changes one application and remembers how it was. `change` always gets the newest version, so a slow rewrite
 * can't wipe out what was typed meanwhile. Quick typing in one place (the same `tag`) becomes one step.
 */
export function editKit(id: string, change: (k: Kit) => Kit, tag = ""): boolean {
  const kit = load().kits.find((k) => k.id === id);
  if (!kit) return false;
  const next = change(kit);
  if (next === kit) return true;
  const h = histories.get(id) ?? fresh;
  const now = Date.now();
  const joins = tag !== "" && tag === h.tag && now - h.at < 900 && now - h.began < 5000;
  histories.set(id, {
    back: joins ? h.back : [...h.back, kit].slice(-MOST_STEPS),
    next: [],
    tag,
    began: joins ? h.began : now,
    at: now,
  });
  return inPlace(next);
}

/** Goes one step back or forward. Returns both versions, or null when there is no step left. */
export function stepKit(id: string, way: "undo" | "redo"): { from: Kit; to: Kit } | null {
  const h = histories.get(id) ?? fresh;
  const from = load().kits.find((k) => k.id === id);
  const to = (way === "undo" ? h.back : h.next).at(-1);
  if (!from || !to) return null;
  histories.set(id, {
    ...fresh,
    back: way === "undo" ? h.back.slice(0, -1) : [...h.back, from],
    next: way === "undo" ? [...h.next, from] : h.next.slice(0, -1),
  });
  inPlace(to);
  return { from, to };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useSaved = () => useSyncExternalStore(subscribe, load, () => empty);
export function useHistory(id: string) {
  const h = useSyncExternalStore(
    subscribe,
    () => histories.get(id) ?? fresh,
    () => fresh,
  );
  return { canUndo: h.back.length > 0, canRedo: h.next.length > 0 };
}
export const useReady = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
