import type { MessageId, Options } from "./schema";

export const documents: { id: MessageId; name: string; hint: string }[] = [
  { id: "email", name: "Application email", hint: "With a subject line, ready to send" },
  { id: "cover_letter", name: "Cover letter", hint: "A one-page letter" },
  { id: "follow_up_1", name: "First follow-up", hint: "If there is no reply after 5 days" },
  { id: "follow_up_2", name: "Second follow-up", hint: "A last polite reminder after 12 days" },
  { id: "whatsapp", name: "WhatsApp or SMS", hint: "Short message to the recruiter" },
  { id: "linkedin", name: "LinkedIn note", hint: "Under 300 characters" },
  { id: "referral", name: "Referral request", hint: "To someone who works there" },
  { id: "thank_you", name: "Thank-you note", hint: "To send after the interview" },
  { id: "interview", name: "Interview practice", hint: "Likely questions with your answers" },
];
export const documentName = (id: string) => documents.find((d) => d.id === id)?.name ?? "Resume";

export const tones: { id: Options["tone"]; name: string }[] = [
  { id: "formal", name: "Formal" },
  { id: "warm", name: "Warm" },
  { id: "confident", name: "Confident" },
  { id: "simple", name: "Simple" },
];
export const lengths: { id: Options["length"]; name: string }[] = [
  { id: "short", name: "Short" },
  { id: "standard", name: "Standard" },
  { id: "detailed", name: "Detailed" },
];

export const sameLanguage = "Same as the job post";
export const languages = [
  sameLanguage,
  "English",
  "Hindi",
  "Hinglish",
  "Arabic",
  "Assamese",
  "Bengali",
  "Bulgarian",
  "Catalan",
  "Chinese (Simplified)",
  "Chinese (Traditional)",
  "Croatian",
  "Czech",
  "Danish",
  "Dutch",
  "Estonian",
  "Filipino",
  "Finnish",
  "French",
  "German",
  "Greek",
  "Gujarati",
  "Hebrew",
  "Hungarian",
  "Indonesian",
  "Italian",
  "Japanese",
  "Kannada",
  "Korean",
  "Latvian",
  "Lithuanian",
  "Malay",
  "Malayalam",
  "Marathi",
  "Nepali",
  "Norwegian",
  "Odia",
  "Persian",
  "Polish",
  "Portuguese (Brazil)",
  "Portuguese (Portugal)",
  "Punjabi",
  "Romanian",
  "Russian",
  "Serbian",
  "Sinhala",
  "Slovak",
  "Slovenian",
  "Spanish",
  "Swahili",
  "Swedish",
  "Tamil",
  "Telugu",
  "Thai",
  "Turkish",
  "Ukrainian",
  "Urdu",
  "Vietnamese",
];

export const defaultOptions: Options = {
  docs: ["email", "cover_letter", "follow_up_1", "follow_up_2", "whatsapp", "linkedin"],
  language: sameLanguage,
  tone: "formal",
  length: "standard",
  pages: "one",
};

export const followUpDays: Partial<Record<MessageId, number>> = { follow_up_1: 5, follow_up_2: 12 };

/** Moves a follow-up that lands on a weekend to the next Monday. */
export function followUpDate(createdAt: string, id: MessageId): Date | null {
  const days = followUpDays[id];
  if (!days) return null;
  const d = new Date(createdAt);
  d.setDate(d.getDate() + days);
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d;
}
