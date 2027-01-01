import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { formGroups, forms } from "@/lib/forms/forms";

export const metadata: Metadata = {
  title: "Photo, signature and PDF sizes for exam, bank, PAN and visa forms",
  description:
    "Pick your form and get the photo, signature, thumb print and PDFs in the right size and KB, together. SSC, IBPS, NEET, UPSC, PAN, passport and visas.",
  alternates: { canonical: "/forms" },
};

export default function Forms() {
  return (
    <div className="mx-auto max-w-[86rem] px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-4xl font-extrabold">Fill in a form</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Pick your form. Add your photo and signature once, and get every file in the size it asks for.
      </p>
      <Link
        href="/forms/other"
        className="mt-6 flex max-w-3xl items-center gap-4 rounded-xl bg-ink p-5 text-white hover:bg-[#1d2f52]"
      >
        <span className="flex-1">
          <b className="block font-display text-xl">Your form isn&apos;t here?</b>
          Paste its instructions, from any country and in any language. The sizes are set for you.
        </span>
        <ArrowRight size={24} className="shrink-0" aria-hidden />
      </Link>
      {formGroups.map((group) => (
        <section key={group} className="mt-10">
          <h2 className="text-2xl font-bold">{group}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {forms
              .filter((f) => f.group === group)
              .map((f) => (
                <li key={f.id}>
                  <Link href={`/forms/${f.id}`} className="card block h-full p-4 hover:border-accent">
                    <b className="block text-lg">{f.name}</b>
                    <span className="text-muted">{f.files.map((x) => x.name).join(", ")}</span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
