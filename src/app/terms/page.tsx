import type { Metadata } from "next";
import { TextPage } from "@/components/text-page";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: `The simple rules for using ${site.name}.`,
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <TextPage
      title="Terms"
      intro="Short rules for using this tool."
      parts={[
        [
          "You are responsible for what you send",
          [
            "The documents are drafts written by AI from your details. They can contain mistakes. Read them, correct them, and send only what is true.",
          ],
        ],
        [
          "No promise of a reply or a job",
          ["Employers decide for themselves. We can't promise a response, an interview or an offer."],
        ],
        [
          "Use it fairly",
          [
            "Use only your own details, or those of someone who asked for your help. Don't use the tool to deceive anyone, to send bulk messages, or to overload the service.",
          ],
        ],
        [
          "Check special requirements",
          [
            "Some employers and countries ask for a set form, a photo, a licence or certified papers. The job post and official sources come first.",
          ],
        ],
        ["Age", ["You must be 18 or older, or have a parent or guardian use it with you."]],
        ["Availability", ["The tool is free and may be busy, change or stop. Download anything you want to keep."]],
      ]}
    />
  );
}
