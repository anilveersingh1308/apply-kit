import type { Zippable } from "fflate";

export async function zipFiles(files: Record<string, Blob>): Promise<Blob> {
  const { zipSync } = await import("fflate");
  const all: Zippable = {};
  for (const [name, blob] of Object.entries(files))
    all[name] = [new Uint8Array(await blob.arrayBuffer()), { level: 1 }];
  return new Blob([new Uint8Array(zipSync(all))], { type: "application/zip" });
}

/** Two files with the same name would replace each other in a zip. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const count = (seen.get(n) ?? 0) + 1;
    seen.set(n, count);
    return count === 1 ? n : n.replace(/(\.[^.]+)?$/, `-${count}$1`);
  });
}
