import type { Job, Kit, Message } from "./schema";

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = value;
    box.style.cssText = "position:fixed;opacity:0";
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

const enc = encodeURIComponent;
export const mailLink = (to: string, m: Message) =>
  `mailto:${enc(to).replace(/%40/g, "@")}?subject=${enc(m.subject)}&body=${enc(m.body.replace(/\n/g, "\r\n"))}`;
export const gmailLink = (to: string, m: Message) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(to)}&su=${enc(m.subject)}&body=${enc(m.body)}`;

/** WhatsApp needs a full international number. Without one, the person picks the chat. */
export function whatsappNumber(job: Job): string {
  const raw = job.contactPhone.trim();
  const digits = raw.replace(/\D/g, "");
  if (/^(\+|00)/.test(raw)) return digits.replace(/^00/, "");
  if (job.countryCode.toUpperCase() === "IN" && /^0?[6-9]\d{9}$/.test(digits)) return `91${digits.slice(-10)}`;
  return "";
}
export const whatsappLink = (job: Job, m: Message) => `https://wa.me/${whatsappNumber(job)}?text=${enc(m.body)}`;

/** A calendar file that opens in Google, Apple and Outlook calendars. */
export function reminder(kit: Kit, m: Message, on: Date): Blob {
  const day = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const next = new Date(on);
  next.setDate(next.getDate() + 1);
  const safe = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  // The calendar format allows 75 bytes a line; longer ones continue on a line that starts with a space.
  const fold = (s: string) => {
    const out: string[] = [];
    let line = "";
    let size = 0;
    for (const c of s) {
      const n = new TextEncoder().encode(c).length;
      if (size + n > 73) {
        out.push(line);
        line = " ";
        size = 1;
      }
      line += c;
      size += n;
    }
    return [...out, line].join("\r\n");
  };
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ApplyKit//EN",
    "BEGIN:VEVENT",
    `UID:${kit.id}-${m.id}@applykit`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART;VALUE=DATE:${day(on)}`,
    `DTEND;VALUE=DATE:${day(next)}`,
    `SUMMARY:${safe(`Follow up: ${[kit.job.title, kit.job.company].filter(Boolean).join(", ") || "job application"}`)}`,
    `DESCRIPTION:${safe(`Send this only if there has been no reply.\n\n${m.subject}\n\n${m.body}`)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Follow up",
    "TRIGGER:PT9H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Blob([`${lines.map(fold).join("\r\n")}\r\n`], { type: "text/calendar;charset=utf-8" });
}
