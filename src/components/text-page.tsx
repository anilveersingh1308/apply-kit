export function TextPage({ title, intro, parts }: { title: string; intro: string; parts: [string, string[]][] }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-4xl font-extrabold">{title}</h1>
      <p className="mt-4 text-lg text-muted">{intro}</p>
      {parts.map(([heading, lines]) => (
        <section key={heading} className="mt-8">
          <h2 className="text-xl font-bold">{heading}</h2>
          {lines.map((l) => (
            <p key={l} className="mt-2">
              {l}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
