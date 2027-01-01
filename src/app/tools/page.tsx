import type { Metadata } from "next";
import Link from "next/link";
import { Finder } from "@/components/tools/finder";
import { toolGroups, tools } from "@/lib/tools";

export const metadata: Metadata = {
  title: "All photo, signature and PDF functions",
  description:
    "Resize, crop, convert, compress, join, sign, unlock and print. Every photo, signature and PDF function in one place, free and in your browser.",
  alternates: { canonical: "/tools" },
};

export default function Tools() {
  return (
    <div className="mx-auto max-w-[86rem] px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-4xl font-extrabold">Change a file</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Your files stay on your device. Only “Picture to text” uses an AI service, and it says so first.
      </p>
      <div className="mt-6 max-w-2xl">
        <Finder big />
      </div>
      {toolGroups.map((group) => (
        <section key={group} className="mt-10">
          <h2 className="text-2xl font-bold">{group}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tools
              .filter((t) => t.group === group)
              .map((t) => (
                <li key={t.id}>
                  <Link href={`/tools/${t.id}`} className="card block h-full p-4 hover:border-accent">
                    <b className="block text-lg">{t.name}</b>
                    <span className="text-muted">{t.does}</span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
