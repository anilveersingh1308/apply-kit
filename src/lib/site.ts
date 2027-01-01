export const site = {
  name: "ApplyKit",
  tagline: "Every job. Every form. Every file, right the first time.",
  description:
    "Resumes and emails for any job. Photos, signatures and PDFs in the exact size for any form. Free, private, no sign-up.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3500").replace(/\/$/, ""),
};
