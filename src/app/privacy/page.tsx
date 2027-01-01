import type { Metadata } from "next";
import { TextPage } from "@/components/text-page";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${site.name} saves, what it sends to an AI service, and how to delete it.`,
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <TextPage
      title="Privacy"
      intro="There is no account and no database. Your details stay in your browser, and their text leaves it only while something is being written for you."
      parts={[
        [
          "What is saved, and where",
          [
            "Your resume details, choices and finished applications are saved in this browser on this device. We don't keep a copy. If you use a shared computer, choose “Delete everything saved here” when you finish.",
          ],
        ],
        [
          "What is sent to an AI service",
          [
            "PDF and Word files are opened on your device. Their text is sent through our server to an AI service to be read. That text includes the contact details in it. Photos and scanned pages are sent as pictures, because the text has to be read from them.",
            "When documents are written, your facts, your note and the job post are sent. Your phone number, email address and profile links are taken out of your details first and added again afterwards. If you type them into your note or paste them in the job post, they are sent.",
            "The AI service is Groq, in the United States. It says it does not keep requests by default, and may keep them for up to 30 days to fix faults or investigate misuse.",
          ],
        ],
        [
          "What our server does",
          [
            "The server passes your text on and returns the answer. It doesn't save your text or write it to its logs. To prevent misuse, it briefly counts requests from each network address in memory.",
          ],
        ],
        [
          "Photos, signatures and PDFs",
          [
            "The form kits and file functions work inside your browser. Your files aren't uploaded. The face finder and the background changer also run on your device.",
            "Two functions do send something. “Picture to text” sends the picture to the AI service, and says so first. “Any other form” sends the instructions you paste.",
            "If you choose to keep your photo and signature for the next form, they are saved in this browser only. You can delete them in any form kit.",
          ],
        ],
        ["Job links", ["If you paste a link, our server opens that public page and returns its text to you."]],
        ["What we don't do", ["No advertising, no tracking cookies, no visitor analytics, and no selling of data."]],
        [
          "Deleting your data",
          ["Use “Delete everything saved here” below the form, or clear this site's data in your browser settings."],
        ],
      ]}
    />
  );
}
