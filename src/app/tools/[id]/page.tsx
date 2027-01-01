import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ToolView } from "@/components/tools/tool-view";
import { site } from "@/lib/site";
import { findTool, nextSteps, tools } from "@/lib/tools";

type Props = { params: Promise<{ id: string }> };
export const generateStaticParams = () => tools.map((t) => ({ id: t.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tool = findTool((await params).id);
  if (!tool) return {};
  return {
    title: tool.title,
    description: tool.description,
    keywords: tool.words,
    alternates: { canonical: `/tools/${tool.id}` },
    openGraph: { title: tool.title, description: tool.description, url: `/tools/${tool.id}`, images: ["/og.png"] },
  };
}

export default async function ToolPage({ params }: Props) {
  const tool = findTool((await params).id);
  if (!tool) notFound();
  const url = `${site.url}/tools/${tool.id}`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: tool.title,
        url,
        description: tool.description,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      },
      {
        "@type": "FAQPage",
        mainEntity: tool.asks.map(([q, a]) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "All functions", item: `${site.url}/tools` },
          { "@type": "ListItem", position: 2, name: tool.name, item: url },
        ],
      },
    ],
  };
  return (
    <div className="mx-auto max-w-[86rem] px-4 pt-6 pb-14 sm:px-6 print:p-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
      />
      <div className="mb-6 print:hidden">
        <Link
          href="/tools"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-dark underline"
        >
          All functions
        </Link>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{tool.title}</h1>
        <p className="mt-2 max-w-3xl text-lg text-muted">{tool.description}</p>
      </div>
      <ToolView key={tool.id} id={tool.id} />
      <div className="mt-14 grid gap-10 border-t border-line pt-10 lg:grid-cols-3 print:hidden">
        <section>
          <h2 className="text-xl font-bold">How to do it</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-muted">
            {tool.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="text-xl font-bold">Questions</h2>
          <dl className="mt-3 space-y-4">
            {tool.asks.map(([q, a]) => (
              <div key={q}>
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-0.5 text-muted">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className="text-xl font-bold">Goes well with</h2>
          <ul className="mt-3 space-y-3">
            {nextSteps[tool.id].map(([id, why]) => (
              <li key={id}>
                <Link
                  href={`/tools/${id}`}
                  className="inline-flex min-h-6 items-center font-semibold text-accent-dark underline"
                >
                  {findTool(id)?.name}
                </Link>
                <span className="block text-muted">{why}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
