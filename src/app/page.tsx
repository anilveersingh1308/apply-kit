import { ArrowRight, BriefcaseBusiness, FileStack, IdCard } from "lucide-react";
import Link from "next/link";
import { FileAdviser } from "@/components/tools/file-adviser";
import { Finder } from "@/components/tools/finder";
import { forms } from "@/lib/forms/forms";
import { site } from "@/lib/site";
import { findTool, tools, type ToolId } from "@/lib/tools";

const doors = [
  {
    href: "/apply",
    icon: BriefcaseBusiness,
    name: "Apply for a job",
    text: "Paste a job post. Get the resume, email, cover letter, follow-ups and messages for it.",
  },
  {
    href: "/forms",
    icon: IdCard,
    name: "Fill in a form",
    text: "Pick the exam, card or visa. Get every photo, signature and PDF in the right size, together.",
  },
  {
    href: "/tools",
    icon: FileStack,
    name: "Change a file",
    text: "Crop, resize, convert, shrink, join, sign or unlock. All in your browser.",
  },
];
const known = ["ssc", "ibps", "neet", "upsc", "railway", "pan", "passport-india", "us-visa"];
const hidden: [ToolId, string][] = [
  ["pdf-password", "Your e-Aadhaar is refused? It has a password. Remove it in one step."],
  ["image-size-kb", "File too small? You can also raise a photo's KB without changing how it looks."],
  ["sign-pdf", "Self-attest a marksheet without a printer: signature, date and words."],
  ["hide-details", "Cover your Aadhaar number for good before you send a copy."],
  ["photo-sheet", "Turn one photo into a full 4 × 6 sheet and print it for a few rupees."],
  ["join-images", "Put both sides of a card on one page, or photo and signature in one file."],
];
const data = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${site.url}/#site`, url: site.url, name: site.name },
    {
      "@type": "WebApplication",
      name: site.name,
      url: site.url,
      description: site.description,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    },
    {
      "@type": "ItemList",
      name: "Main pages",
      itemListElement: doors.map((d, i) => ({
        "@type": "SiteNavigationElement",
        position: i + 1,
        name: d.name,
        url: `${site.url}${d.href}`,
      })),
    },
  ],
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
      />
      <div className="airmail" aria-hidden />
      <div className="mx-auto grid max-w-[86rem] gap-8 px-4 pt-8 pb-14 sm:px-6 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14">
        <div>
          <h1 className="text-[2.125rem] font-extrabold sm:text-5xl lg:text-[2.5rem] xl:text-[2.75rem]">
            <span className="block">Every job. Every form.</span>
            <span className="block">Every file, right the first time.</span>
          </h1>
          <p className="mt-4 text-lg text-muted">
            Resumes and emails for any job. Photos, signatures and PDFs in the exact size any form asks for. Free,
            private and without an account.
          </p>
          <div className="mt-6">
            <Finder big />
          </div>
          <p className="mt-5 text-sm font-semibold">Ready-made form kits</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {forms
              .filter((f) => known.includes(f.id))
              .map((f) => (
                <li key={f.id}>
                  <Link
                    href={`/forms/${f.id}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold hover:border-accent"
                  >
                    {f.short}
                  </Link>
                </li>
              ))}
            <li>
              <Link
                href="/forms"
                className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-accent-dark underline"
              >
                All {forms.length} forms
              </Link>
            </li>
          </ul>
        </div>
        <FileAdviser />
      </div>

      <section aria-label="Main parts" className="border-y border-line bg-surface">
        <ul className="mx-auto grid max-w-[86rem] divide-line px-4 max-md:divide-y sm:px-6 md:grid-cols-3 md:divide-x">
          {doors.map(({ href, icon: Icon, name, text }) => (
            <li key={href}>
              <Link href={href} className="group flex h-full gap-4 py-7 md:px-7">
                <Icon size={28} className="mt-1 shrink-0 text-accent" aria-hidden />
                <span>
                  <span className="flex items-center gap-2 font-display text-xl font-bold group-hover:text-accent-dark">
                    {name}{" "}
                    <ArrowRight size={19} className="transition-transform group-hover:translate-x-1" aria-hidden />
                  </span>
                  <span className="mt-1 block text-muted">{text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-[86rem] px-4 py-12 sm:px-6 sm:py-16">
        <h2 className="text-3xl font-bold">Did you know you can do this?</h2>
        <p className="mt-2 text-muted">Six things that send people to a shop, and don&apos;t need to.</p>
        <ul className="mt-7 grid gap-x-10 gap-y-1 md:grid-cols-2">
          {hidden.map(([id, text]) => (
            <li key={id} className="border-t border-line">
              <Link href={`/tools/${id}`} className="group flex items-center gap-4 py-4">
                <span className="min-w-0 flex-1">
                  <b className="block text-lg group-hover:text-accent-dark">{findTool(id)?.name}</b>
                  <span className="text-muted">{text}</span>
                </span>
                <ArrowRight
                  size={20}
                  className="shrink-0 text-accent transition-transform group-hover:translate-x-1"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/tools" className="btn mt-7">
          See all {tools.length} file functions
        </Link>
      </section>
    </>
  );
}
