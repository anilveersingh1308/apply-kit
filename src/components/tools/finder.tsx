"use client";

import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { forms } from "@/lib/forms/forms";
import { search, tools } from "@/lib/tools";
import { Panel } from "../ui";

type Entry = { name: string; does: string; words: string; href: string };
const extra: Entry[] = [
  {
    name: "Resume and email for a job",
    does: "Paste a job post and get the whole application",
    words: "resume cv biodata cover letter email job naukri application follow up linkedin whatsapp",
    href: "/apply",
  },
  {
    name: "Resume without experience",
    does: "Write a few facts and get a resume",
    words: "fresher no resume first job student biodata banana",
    href: "/apply",
  },
  {
    name: "Interview practice",
    does: "Likely questions with your own answers",
    words: "interview questions preparation thank you note sakshatkar",
    href: "/apply",
  },
  {
    name: "Any other form",
    does: "Paste its instructions and the sizes are set for you",
    words: "custom form other exam scholarship admission college state psc instructions rules",
    href: "/forms/other",
  },
];
export const entries: Entry[] = [
  ...extra,
  ...forms.map((f) => ({
    name: `${f.name}: photo, signature and files`,
    does: "All files in the right size, together",
    words: `${f.words} photo signature size resize form`,
    href: `/forms/${f.id}`,
  })),
  ...tools.map((t) => ({ name: t.name, does: t.does, words: t.words, href: `/tools/${t.id}` })),
];
const popular = [
  "/forms/ssc",
  "/tools/compress-pdf",
  "/tools/signature",
  "/tools/sign-pdf",
  "/tools/hide-details",
  "/tools/pdf-password",
];

/** Search over everything, in the words people use. Opens with the button, or with Ctrl+K. */
export function Finder({ big }: { big?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const found = query.trim() ? search(entries, query).slice(0, 8) : entries.filter((e) => popular.includes(e.href));

  useEffect(() => {
    if (big) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          big
            ? "flex min-h-14 w-full items-center gap-3 rounded-xl border border-[#8a99b0] bg-surface px-4 text-left text-lg text-muted hover:border-accent"
            : "btn"
        }
      >
        <Search size={big ? 22 : 18} aria-hidden />
        {big ? (
          "What do you need? Try “photo 20 KB” or “aadhaar”"
        ) : (
          <span className="max-sm:sr-only">Find a function</span>
        )}
      </button>
      <Panel open={open} title="What do you need to do?" onClose={close}>
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute top-3.5 left-3.5 text-muted" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="finder-list"
            aria-activedescendant={found[active] ? `finder-${active}` : undefined}
            aria-label="Search all functions"
            className="field pl-10"
            placeholder="e.g. signature 10 KB, pdf chota karna, SSC"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
              if (by) {
                e.preventDefault();
                const next = Math.max(0, Math.min(found.length - 1, active + by));
                setActive(next);
                list.current?.children[next]?.scrollIntoView({ block: "nearest" });
              } else if (e.key === "Enter" && found[active]) {
                e.preventDefault();
                go(found[active].href);
              }
            }}
          />
        </div>
        <p className="mt-4 mb-1 text-sm font-semibold text-muted">
          {query.trim() ? (found.length ? "Results" : "") : "People often miss these"}
        </p>
        <ul ref={list} id="finder-list" role="listbox" aria-label="Functions">
          {found.map((e, i) => (
            <li
              key={`${e.href}${e.name}`}
              id={`finder-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setActive(i)}
              onClick={() => go(e.href)}
              className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${i === active ? "bg-soft" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <b className="block">{e.name}</b>
                <span className="text-sm text-muted">{e.does}</span>
              </span>
              <ArrowRight size={17} className="shrink-0 text-accent" aria-hidden />
            </li>
          ))}
        </ul>
        {query.trim() && !found.length ? (
          <p>
            Nothing matches that. Try other words, or{" "}
            <Link href="/tools" className="font-semibold text-accent-dark underline" onClick={close}>
              see every function
            </Link>
            .
          </p>
        ) : null}
      </Panel>
    </>
  );
}
