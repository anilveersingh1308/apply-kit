"use client";

import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileType2,
  Mail,
  MessageCircle,
  WandSparkles,
} from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { followUpDate } from "@/lib/options";
import { canDraw, fileName, isRightToLeft, type Look } from "@/lib/render/look";
import type { Kit, Message } from "@/lib/schema";
import { copyText, download, gmailLink, mailLink, reminder, whatsappLink, whatsappNumber } from "@/lib/send";
import { Spinner, toast, useBusy } from "./ui";

const quick = [
  ["Shorter", "Make it about a third shorter. Keep the strongest facts."],
  ["More formal", "Make it more formal and respectful."],
  ["Warmer", "Make it warmer and more personal, still professional."],
  ["Simpler words", "Use simpler words and shorter sentences."],
] as const;

type Change = (fn: (k: Kit) => Kit, tag?: string) => void;
type Props = { kit: Kit; message: Message; look: Look; change: Change };

export function MessageView({ kit, message: m, look, change }: Props) {
  const [busy, run] = useBusy();
  const [copied, setCopied] = useState("");
  const [wish, setWish] = useState("");
  const set = (next: Message, tag = "") =>
    change((current) => ({
      ...current,
      messages: current.messages.map((x) => (x.id === m.id ? next : x)),
    }), tag);
  const isEmail = ["email", "follow_up_1", "follow_up_2", "thank_you"].includes(m.id);
  const isLetter = m.id === "cover_letter";
  const isChat = m.id === "whatsapp" || m.id === "referral";
  const rewriting = busy !== "" && busy !== "pdf" && busy !== "docx";
  const due = followUpDate(kit.createdAt, m.id);
  const to = kit.job.contactEmail;
  const dir = isRightToLeft(m.body) ? "rtl" : "ltr";

  const copy = async (what: string, value: string) => {
    if (!(await copyText(value))) return toast("Copying was blocked. Select the text and copy it yourself.", true);
    setCopied(what);
    setTimeout(() => setCopied(""), 2000);
  };
  const rewrite = (name: string, instruction: string) =>
    run(name, async () => {
      const answer = await api.rewrite({
        message: m,
        instruction,
        profile: kit.source,
        note: kit.note,
        job: kit.jobText,
      });
      set(answer.message);
      setWish("");
      toast("Changed. Read it again before you send it.");
    });
  const letter = (kind: "pdf" | "docx") =>
    run(kind, async () => {
      const p = kit.resume?.profile ?? kit.source;
      const written = new Date(kit.createdAt);
      const date = written.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      const blob =
        kind === "docx"
          ? await (await import("@/lib/render/docx")).letterDocx(p, m, date, look)
          : await (await import("@/lib/render/pdf")).letterPdf(p, m, date, look);
      download(blob, `${fileName(kit.source.name, kit.job.title, "Cover_Letter")}.${kind}`);
      toast("Saved to your downloads.");
    });

  return (
    <div className="card overflow-hidden print:hidden">
      <div className="grid gap-4 p-4 sm:p-6">
        {due ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-soft p-3 pl-4">
            <p className="flex-1 basis-56 text-sm">
              Send this on{" "}
              <b>
                {due.toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "short", year: "numeric" })}
              </b>{" "}
              if there is no reply.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() =>
                download(reminder(kit, m, due), `${fileName("Follow_up", kit.job.company || kit.job.title)}.ics`)
              }
            >
              <CalendarPlus size={18} aria-hidden /> Add a reminder
            </button>
          </div>
        ) : null}

        {isEmail ? (
          <>
            <div>
              <label htmlFor={`to-${m.id}`} className="mb-1.5 block text-sm font-semibold">
                To
              </label>
              <input
                id={`to-${m.id}`}
                type="email"
                className="field"
                placeholder="Add the employer's email"
                value={to}
                onChange={(e) =>
                  change(
                    (current) => ({ ...current, job: { ...current.job, contactEmail: e.target.value } }),
                    "job.contactEmail",
                  )
                }
              />
            </div>
            <div>
              <label htmlFor={`s-${m.id}`} className="mb-1.5 block text-sm font-semibold">
                Subject
              </label>
              <div className="flex gap-2">
                <input
                  id={`s-${m.id}`}
                  dir={dir}
                  className="field"
                  maxLength={200}
                  value={m.subject}
                  onChange={(e) => set({ ...m, subject: e.target.value }, `message.${m.id}.subject`)}
                />
                <button
                  type="button"
                  className="btn shrink-0"
                  aria-label="Copy the subject"
                  onClick={() => copy("subject", m.subject)}
                >
                  {copied === "subject" ? (
                    <Check size={18} className="text-success" aria-hidden />
                  ) : (
                    <Copy size={18} aria-hidden />
                  )}
                </button>
              </div>
            </div>
          </>
        ) : null}

        <div>
          <label htmlFor={`b-${m.id}`} className="mb-1.5 block text-sm font-semibold">
            {m.id === "interview" ? "Questions and answers" : isLetter ? "Letter" : "Message"}
          </label>
          <textarea
            id={`b-${m.id}`}
            dir={dir}
            className="field field-sizing-content min-h-44 leading-relaxed"
            maxLength={6000}
            value={m.body}
            disabled={rewriting}
            onChange={(e) => set({ ...m, body: e.target.value }, `message.${m.id}.body`)}
          />
          {m.id === "linkedin" ? (
            <p className={`mt-1 text-sm ${m.body.length > 300 ? "font-semibold text-danger" : "text-muted"}`}>
              {m.body.length} of 300 characters
              {m.body.length > 300 ? ". LinkedIn won't accept it until it is shorter." : ""}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-main" onClick={() => copy("body", m.body)}>
            {copied === "body" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
            {copied === "body" ? "Copied" : "Copy text"}
          </button>
          {isEmail ? (
            <>
              <a className="btn" href={gmailLink(to, m)} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={18} aria-hidden /> Open in Gmail
              </a>
              <a className="btn" href={mailLink(to, m)}>
                <Mail size={18} aria-hidden /> Open in mail app
              </a>
            </>
          ) : null}
          {isChat ? (
            <a
              className="btn"
              href={whatsappLink(m.id === "whatsapp" ? kit.job : { ...kit.job, contactPhone: "" }, m)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={18} aria-hidden /> Open in WhatsApp
            </a>
          ) : null}
          {isLetter && canDraw(m.body + kit.source.name) ? (
            <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => letter("pdf")}>
              {busy === "pdf" ? <Spinner /> : <Download size={18} aria-hidden />} PDF
            </button>
          ) : null}
          {isLetter ? (
            <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => letter("docx")}>
              {busy === "docx" ? <Spinner /> : <FileType2 size={18} aria-hidden />} Word file
            </button>
          ) : null}
        </div>
        {m.id === "email" ? (
          <p className="text-sm text-muted">
            Attach your resume after the email opens. Websites can&apos;t attach files for you.
          </p>
        ) : null}
        {m.id === "whatsapp" && !whatsappNumber(kit.job) ? (
          <p className="text-sm text-muted">We found no WhatsApp number in the post, so you choose the chat.</p>
        ) : null}
      </div>

      <div className="border-t border-line bg-bg p-4 sm:p-6">
        <p className="mb-2 text-sm font-semibold">Change it</p>
        <div className="flex flex-wrap gap-2">
          {quick.map(([name, instruction]) => (
            <button
              key={name}
              type="button"
              className="btn"
              disabled={Boolean(busy)}
              onClick={() => rewrite(name, instruction)}
            >
              {busy === name ? <Spinner /> : null} {name}
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (wish.trim().length > 1) rewrite("wish", wish.trim());
          }}
        >
          <input
            aria-label="Tell us what to change"
            className="field flex-1 basis-56"
            maxLength={300}
            placeholder="Or say what to change, in your own words"
            value={wish}
            onChange={(e) => setWish(e.target.value)}
          />
          <button type="submit" className="btn" disabled={Boolean(busy) || wish.trim().length < 2}>
            {busy === "wish" ? <Spinner /> : <WandSparkles size={18} aria-hidden />} Rewrite
          </button>
        </form>
      </div>
    </div>
  );
}
