import type { Metadata } from "next";
import { Workbench } from "@/components/workbench";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Resume, email and cover letter for a job post",
  description:
    "Paste a job post and add your resume or a few facts. Get a resume made for that job, an email, a cover letter, follow-ups and messages.",
  alternates: { canonical: "/apply" },
};

const steps = [
  [
    "Tell it who you are",
    "Add a resume in any format, paste some text, or just write a few facts about yourself. It is remembered in your browser, so you do this once.",
  ],
  [
    "Add the job",
    "Paste the post, a link, a WhatsApp forward or a screenshot. If it lists several roles, say which one you want.",
  ],
  [
    "Check and send",
    "Every document is compared with your details. Anything it can't trace back to you is marked, so you can fix it before you send.",
  ],
];

const questions = [
  [
    "Can I use it without a resume?",
    "Yes. Choose “I don't have one” and write about yourself in your own words, in any language. School, home projects, family business and part-time work all count.",
  ],
  [
    "Will it invent experience to make me look better?",
    "It is built not to. Employers, schools, dates and marks are always copied from what you gave. The wording is written by AI and then checked, and unknown numbers and claims are pointed out. Mistakes are still possible, so read everything once before sending.",
  ],
  [
    "Which jobs and countries does it work for?",
    "Any field: hospitals, shops, factories, schools, offices, software, transport and more. It follows the customs of the job's country and can write in more than 50 languages. Some countries ask for special forms or a photo, so check the post.",
  ],
  [
    "Can I leave some things out?",
    "Yes. After your resume is read, open “Choose what to use” and untick any job, project or course. Those parts aren't sent or used for that application.",
  ],
  [
    "Will I get a reply?",
    "Nobody can promise that. A clear, honest and specific application gives you a better chance, and the follow-ups help when an employer is busy.",
  ],
  [
    "Is it free, and where is my data?",
    "It is free and there is no account. Your details stay in your browser, and you can delete them at any time. Their text is sent to an AI service while your documents are written.",
  ],
];

const data = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: `${site.name} job application writer`,
      url: `${site.url}/apply`,
      description: "Turns a job post into a tailored resume, email, cover letter, follow-ups and messages.",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    },
    {
      "@type": "FAQPage",
      mainEntity: questions.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ],
};

export default function Apply() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
      />
      <div className="airmail print:hidden" aria-hidden />
      <div className="mx-auto max-w-[86rem] px-4 pt-7 pb-14 sm:px-6 sm:pt-10 print:p-0">
        <div className="mb-5 max-w-3xl print:hidden">
          <h1 className="text-[2rem] font-extrabold sm:text-5xl">
            <span className="block">One job post in.</span>
            <span className="block">A full application out.</span>
          </h1>
          <p className="mt-3 text-lg text-muted">
            Get a resume made for that job, plus the email, cover letter, follow-ups and messages to go with it. For any
            field, with or without a resume.
          </p>
        </div>
        <Workbench />
      </div>

      <section id="how" className="border-t border-line bg-surface print:hidden">
        <div className="mx-auto max-w-[86rem] px-4 py-12 sm:px-6 sm:py-16">
          <h2 className="text-3xl font-bold">How it works</h2>
          <ol className="mt-7 grid gap-7 md:grid-cols-3">
            {steps.map(([title, text], i) => (
              <li key={title} className="border-t-2 border-ink pt-4">
                <h3 className="text-xl font-bold">
                  {i + 1}. {title}
                </h3>
                <p className="mt-2 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="questions" className="print:hidden">
        <div className="mx-auto grid max-w-[86rem] gap-6 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[20rem_1fr]">
          <h2 className="text-3xl font-bold">Questions</h2>
          <div className="divide-y divide-line border-y border-line">
            {questions.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="text-2xl leading-none text-accent group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="max-w-3xl pb-5 text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
