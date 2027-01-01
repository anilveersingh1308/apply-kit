import "server-only";
import type { FileRule } from "@/lib/schema";

/** Keeps only numbers that really stand in the pasted text. A guessed limit would get a form rejected. */
export function onlyWritten(files: FileRule[], text: string): FileRule[] {
  const western = text.replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x966));
  const written = new Set((western.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  const kb = (n: number) => (written.has(n) || written.has(n / 1000) || written.has(n / 1024) ? n : 0);
  return files
    .map((f) => {
      // 3.5 cm may come back as 35 mm. Both sides must have been changed in the same way.
      const near = (n: number, by: number) => written.has(Number((n * by).toFixed(3)));
      const sized = [1, 10, 0.1].some((by) => near(f.width, by) && near(f.height, by));
      return {
        ...f,
        name: f.name.replace(/^./u, (c) => c.toUpperCase()),
        width: sized ? f.width : 0,
        height: sized ? f.height : 0,
        minKB: kb(f.minKB),
        maxKB: kb(f.maxKB),
      };
    })
    .filter((f) => f.name && (f.width || f.maxKB || f.minKB));
}
