import type { Metadata } from "next";
import Link from "next/link";
import { OtherForm } from "@/components/tools/other-form";

export const metadata: Metadata = {
  title: "Photo and signature size for any form",
  description:
    "Paste the instructions of any form, in any language. The photo, signature and PDF sizes are read from them, and your files are made to fit.",
  alternates: { canonical: "/forms/other" },
};

export default function Other() {
  return (
    <div className="mx-auto max-w-[86rem] px-4 pt-6 pb-14 sm:px-6">
      <Link
        href="/forms"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-dark underline"
      >
        All forms
      </Link>
      <h1 className="text-3xl font-extrabold sm:text-4xl">Any other form</h1>
      <p className="mt-2 mb-6 max-w-3xl text-lg text-muted">
        Exams, scholarships, colleges, visas and company forms, from any country.
      </p>
      <OtherForm />
    </div>
  );
}
