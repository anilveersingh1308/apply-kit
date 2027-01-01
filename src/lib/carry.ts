import { useSyncExternalStore } from "react";

/** Files on their way from one function to the next. They live in memory only and vanish with the page. */
let waiting: File[] = [];
export const passOn = (files: File[]) => void (waiting = files);
export function takeOver(accepts: (f: File) => boolean): File[] {
  const files = waiting.filter(accepts);
  waiting = [];
  return files;
}

/** The person's own photo, signature and thumb print, kept on this device only when they ask for it. */
export const keepable = ["photo", "signature", "thumb", "declaration"] as const;
export type Keepable = (typeof keepable)[number];
type Kept = Partial<Record<Keepable, File>>;

let kept: Kept = {};
let loaded = false;
const none: Kept = {};
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());

function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("applykit", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = work(db.transaction("files", mode).objectStore("files"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.transaction?.addEventListener("complete", () => db.close());
    };
  });
}

async function load() {
  loaded = true;
  try {
    const found = await Promise.all(
      keepable.map((k) => store("readonly", (s) => s.get(k) as IDBRequest<File | undefined>)),
    );
    kept = Object.fromEntries(keepable.flatMap((k, i) => (found[i] ? [[k, found[i]]] : [])));
    tell();
  } catch {
    // Private windows may have no storage. Everything else still works.
  }
}

export async function keep(kind: Keepable, file: File): Promise<boolean> {
  kept = { ...kept, [kind]: file };
  tell();
  try {
    await store("readwrite", (s) => s.put(file, kind));
    return true;
  } catch {
    return false;
  }
}
export async function forgetFiles() {
  kept = {};
  tell();
  try {
    await store("readwrite", (s) => s.clear());
  } catch {}
}

export const useKept = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      if (!loaded) load();
      return () => void watchers.delete(w);
    },
    () => kept,
    () => none,
  );
