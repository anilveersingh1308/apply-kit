import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormKit } from "@/components/tools/form-kit";
import { findForm, forms, specText } from "@/lib/forms/forms";

type Props = { params: Promise<{ id: string }> };
export const generateStaticParams = () => forms.map((f) => ({ id: f.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const form = findForm((await params).id);
  if (!form) return {};
  const has = (kind: string) => form.files.some((f) => f.kind === kind);
  const what = has("photo")
    ? has("signature")
      ? "photo and signature"
      : "photo"
    : has("signature")
      ? "signature"
      : "file";
  const title = `${form.short} ${what} size, and resize tool`;
  const sizes = form.files.slice(0, 2).map((f) => `${f.name.toLowerCase()} ${specText(f)}`);
  const description = `${form.name}: ${sizes.join("; ")}. Make every file in the right size.`.slice(0, 158);
  return {
    title,
    description,
    keywords: form.words,
    alternates: { canonical: `/forms/${form.id}` },
    openGraph: { title, description, url: `/forms/${form.id}`, images: ["/og.png"] },
  };
}

export default async function FormPage({ params }: Props) {
  const form = findForm((await params).id);
  if (!form) notFound();
  return (
    <div className="mx-auto max-w-[86rem] px-4 pt-6 pb-14 sm:px-6">
      <Link
        href="/forms"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-dark underline"
      >
        All forms
      </Link>
      <h1 className="text-3xl font-extrabold sm:text-4xl">{form.name}</h1>
      <p className="mt-2 mb-6 max-w-3xl text-lg text-muted">
        Add each file. It is cropped, sized and checked against the rule. Then download them together.
      </p>
      <FormKit key={form.id} form={form} />
    </div>
  );
}
