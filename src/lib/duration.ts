const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function monthNumber(text: string, today: Date): { at: number; exact: boolean } | null {
  if (/^(present|current|now|today|ongoing|till date|to date)/i.test(text.trim()))
    return { at: today.getFullYear() * 12 + today.getMonth(), exact: true };
  const year = text.match(/\b(19|20)\d{2}\b/)?.[0];
  if (!year) return null;
  const named = months.findIndex((m) => new RegExp(`\\b${m}`, "i").test(text));
  const numbered = Number(text.match(/\b(0?[1-9]|1[0-2])[/.-](?:19|20)\d{2}\b/)?.[1] ?? 0) - 1;
  const month = named >= 0 ? named : numbered;
  return { at: Number(year) * 12 + Math.max(month, 0), exact: month >= 0 };
}

/** Works out how long a job lasted, because writers are unreliable at date sums. Empty when the dates are unclear. */
export function duration(start: string, end: string, today: Date): string {
  const a = monthNumber(start, today);
  const b = monthNumber(end, today);
  if (!a || !b || b.at < a.at) return "";
  const exact = a.exact && b.exact;
  const total = b.at - a.at + (exact ? 1 : 0);
  if (!exact)
    return total >= 12 ? `about ${Math.round(total / 12)} year${Math.round(total / 12) === 1 ? "" : "s"}` : "";
  if (total < 12) return `${total} month${total === 1 ? "" : "s"}`;
  const half = Math.floor(total / 6) / 2;
  return `${half} year${half === 1 ? "" : "s"}`;
}
