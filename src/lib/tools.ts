/** Every function in one list. Search, suggestions, pages and the sitemap are all built from it. */
export type ToolId =
  | "passport-photo"
  | "signature"
  | "resize-image"
  | "crop-image"
  | "image-size-kb"
  | "white-background"
  | "photo-sheet"
  | "join-images"
  | "convert"
  | "images-to-pdf"
  | "merge-pdf"
  | "organise-pdf"
  | "compress-pdf"
  | "sign-pdf"
  | "hide-details"
  | "pdf-password"
  | "picture-to-text";

export type Accept = "image" | "pdf" | "word";
export type Tool = {
  id: ToolId;
  name: string;
  /** One line about the result. */
  does: string;
  group: "Photos and signatures" | "Documents and PDF";
  takes: Accept[];
  /** Words people type, including Hinglish. */
  words: string;
  title: string;
  description: string;
  steps: [string, string, string];
  asks: [string, string][];
};

export const tools: Tool[] = [
  {
    id: "passport-photo",
    name: "Passport and form photo",
    does: "Finds your face and makes the right size",
    group: "Photos and signatures",
    takes: ["image"],
    words:
      "passport size photo id photo visa photo 3.5x4.5 35x45 face photo name date on photo naam tarikh photo banana form photo",
    title: "Passport size photo maker, with name and date",
    description:
      "Make a passport or form photo in the exact size and KB. Finds your face, changes the background, adds name and date. Free and private.",
    steps: [
      "Add a clear photo of your face.",
      "Pick a size. The face is placed for you.",
      "Check the size and download.",
    ],
    asks: [
      [
        "Can it print my name and date on the photo?",
        "Yes. Open “Name and date”. Use it only when the form asks for it.",
      ],
      ["Is my photo uploaded?", "No. The photo is changed inside your browser and never leaves your device."],
    ],
  },
  {
    id: "signature",
    name: "Signature",
    does: "Cleans a photo of your signature, or lets you draw one",
    group: "Photos and signatures",
    takes: ["image"],
    words: "signature resize sign hastakshar thumb impression angutha 140x60 10kb 20kb draw signature transparent",
    title: "Signature resize and clean, 10 KB to 20 KB",
    description:
      "Turn a phone photo of your signature into clean ink on white, in the exact pixels and KB your form needs. Or draw it on the screen.",
    steps: [
      "Sign on white paper and take a photo, or draw it here.",
      "Shadows go, and the space around it is cut away.",
      "Set the size your form asks for and download.",
    ],
    asks: [
      [
        "Do forms accept a signature drawn on screen?",
        "Some don't. GATE, for example, refuses digital signatures. Paper and black ink is the safe choice.",
      ],
      ["Can I get a see-through signature for Word or PDF?", "Yes. Choose PNG and a clear background."],
    ],
  },
  {
    id: "resize-image",
    name: "Resize a picture",
    does: "Exact pixels, cm, mm or inches, and KB",
    group: "Photos and signatures",
    takes: ["image"],
    words: "resize image photo size change pixels cm mm inch dpi width height photo chota karna",
    title: "Resize an image in pixels, cm, mm or inches",
    description:
      "Resize a photo to exact pixels or centimetres, set the DPI and keep it between a smallest and largest KB. Works in your browser.",
    steps: ["Add a picture.", "Type the size and the KB limits.", "Check the result and download."],
    asks: [
      [
        "What is DPI?",
        "It says how many pixels are printed in an inch. If a form asks for cm and 200 DPI, type both and the pixels are worked out.",
      ],
      ["Will it look stretched?", "No. The crop box keeps the right shape."],
    ],
  },
  {
    id: "crop-image",
    name: "Crop and straighten",
    does: "Any shape or ratio, with tilt",
    group: "Photos and signatures",
    takes: ["image"],
    words: "crop cut image ratio 1:1 4:5 16:9 rotate straighten tilt photo kaatna",
    title: "Crop and straighten an image online",
    description:
      "Crop to a free shape or a ratio such as 1:1, 4:5 or 16:9, turn and straighten it, then save as JPG, PNG or WebP.",
    steps: ["Add a picture.", "Drag the box, or choose a ratio.", "Download it in the format you need."],
    asks: [["Can I straighten a tilted scan?", "Yes. Move the tilt slider until the lines are level."]],
  },
  {
    id: "image-size-kb",
    name: "Make a picture smaller or larger in KB",
    does: "Many pictures at once",
    group: "Photos and signatures",
    takes: ["image"],
    words: "compress image reduce size kb increase kb 20kb 50kb 100kb minimum size photo kb kam karna badhana",
    title: "Reduce or increase image size in KB",
    description:
      "Bring photos under 20, 50 or 100 KB, or up to a minimum size, without changing how they look. Several at once.",
    steps: ["Add one or more pictures.", "Type the smallest and largest KB.", "Download them one by one or together."],
    asks: [
      [
        "How can a picture become larger in KB?",
        "Some forms refuse small files. We add an empty comment to the file. The picture itself stays the same.",
      ],
    ],
  },
  {
    id: "white-background",
    name: "Change the background",
    does: "White, blue, grey or clear",
    group: "Photos and signatures",
    takes: ["image"],
    words: "remove background white background change blue background transparent png photo background safed",
    title: "Change a photo background to white",
    description:
      "Replace the background behind a person with white, blue, grey or nothing at all. Runs on your own device.",
    steps: [
      "Add a photo of a person.",
      "Choose the new background.",
      "Look closely at the hair and edges, then download.",
    ],
    asks: [
      [
        "Do all forms allow this?",
        "No. Passport offices and NEET, for example, refuse edited photos. For those, use a photo taken against a white wall.",
      ],
    ],
  },
  {
    id: "photo-sheet",
    name: "Print photos on a sheet",
    does: "Many copies on A4 or 4 × 6 inch paper",
    group: "Photos and signatures",
    takes: ["image"],
    words: "print passport photo sheet 4x6 a4 8 copies multiple photos studio print",
    title: "Passport photo sheet for A4 and 4 × 6 print",
    description:
      "Fill an A4 or 4 × 6 inch sheet with passport photos and cutting lines, then print it at home or at a shop.",
    steps: [
      "Add a finished passport photo.",
      "Choose the paper and the photo size.",
      "Download the sheet and print it at 100%.",
    ],
    asks: [
      [
        "Why did my photos print too small?",
        "Choose “Actual size” or 100% in the print window. “Fit to page” shrinks them.",
      ],
    ],
  },
  {
    id: "join-images",
    name: "Join pictures",
    does: "Photo and signature, or both sides of a card, in one file",
    group: "Photos and signatures",
    takes: ["image"],
    words: "join merge images photo and signature together aadhaar front back one page combine side by side dono side",
    title: "Join photo and signature, or both sides of an ID card",
    description:
      "Put two or more pictures in one JPG or PDF, side by side or one below the other. Handy for ID cards and photo with signature.",
    steps: ["Add the pictures in order.", "Choose side by side or one below the other.", "Save as JPG or PDF."],
    asks: [
      [
        "Can both sides of my ID card go on one page?",
        "Yes. Add front and back, choose “One below the other”, and save as PDF.",
      ],
    ],
  },
  {
    id: "convert",
    name: "Convert a file",
    does: "JPG, PNG, WebP, HEIC, PDF, Word and text",
    group: "Documents and PDF",
    takes: ["image", "pdf", "word"],
    words: "convert jpg to pdf pdf to jpg png to jpg heic to jpg word to pdf pdf to word webp docx text format badalna",
    title: "Convert JPG, PNG, HEIC, PDF and Word files",
    description:
      "Change pictures, PDFs and Word files into the format you need. iPhone HEIC photos too. Your files stay on your device.",
    steps: ["Add one or more files.", "Choose the new format.", "Download them one by one or together."],
    asks: [
      [
        "Will a PDF look the same in Word?",
        "No. You get the text in a plain Word file, without columns, tables or pictures.",
      ],
      ["Can it open iPhone HEIC photos?", "Yes. They are turned into JPG or PNG on your device."],
    ],
  },
  {
    id: "images-to-pdf",
    name: "Pictures to PDF",
    does: "Photos or scans in one PDF",
    group: "Documents and PDF",
    takes: ["image", "pdf"],
    words: "image to pdf jpg to pdf scan marksheet certificates photos into pdf ek pdf banana",
    title: "JPG to PDF, with a KB limit",
    description:
      "Put marksheets, certificates and photos into one PDF, in the order you choose, and keep it under the size your form allows.",
    steps: [
      "Add the pictures.",
      "Put them in order and turn any that are sideways.",
      "Set the largest size and download.",
    ],
    asks: [["Can I add a PDF as well?", "Yes. Pictures and PDFs can be mixed in one file."]],
  },
  {
    id: "merge-pdf",
    name: "Join PDFs",
    does: "Several PDFs and pictures in one file",
    group: "Documents and PDF",
    takes: ["pdf", "image"],
    words: "merge pdf combine join certificates one pdf jodna",
    title: "Merge PDFs and images into one file",
    description:
      "Join PDFs and pictures, change the page order, add page numbers and set a size limit. Nothing is uploaded.",
    steps: ["Add the files.", "Move the pages into order.", "Download one PDF."],
    asks: [["Is there a limit?", "Only your device's memory. Very long scans can be slow on an older phone."]],
  },
  {
    id: "organise-pdf",
    name: "Split and arrange pages",
    does: "Take out, turn, delete or reorder pages",
    group: "Documents and PDF",
    takes: ["pdf"],
    words: "split pdf extract pages delete page rotate reorder remove page alag karna",
    title: "Split a PDF, delete, turn and reorder pages",
    description:
      "Keep only the pages you need, turn sideways scans, change the order, or save every page as its own PDF.",
    steps: [
      "Add a PDF.",
      "Type the pages to keep, or use the buttons on each page.",
      "Download one PDF, or one for each page.",
    ],
    asks: [["How do I keep only some pages?", "Type them in “Pages to keep”, such as 1-3, 5."]],
  },
  {
    id: "compress-pdf",
    name: "Make a PDF smaller",
    does: "Under 100, 200, 300 or 500 KB",
    group: "Documents and PDF",
    takes: ["pdf", "image"],
    words: "compress pdf reduce pdf size 100kb 200kb 300kb 500kb 1mb pdf chota karna kam",
    title: "Compress a PDF to 100, 200, 300 or 500 KB",
    description:
      "Bring a PDF under an exact KB limit. Pictures are made lighter first, so your text stays sharp whenever possible.",
    steps: ["Add a PDF.", "Choose the limit your form gives.", "Read a page to check it, then download."],
    asks: [
      [
        "Will the text stay readable?",
        "Usually. We first lighten only the pictures. If that isn't enough, pages are redrawn as pictures, and we tell you.",
      ],
    ],
  },
  {
    id: "sign-pdf",
    name: "Sign or self-attest",
    does: "Put your signature, date and “Self attested” on a copy",
    group: "Documents and PDF",
    takes: ["pdf", "image"],
    words: "sign pdf self attested self attest signature on pdf date stamp swayam satyapit",
    title: "Self-attest a document or sign a PDF online",
    description:
      "Add your signature, the date and “Self attested” to a marksheet, ID copy or any PDF, without printing it.",
    steps: [
      "Add the document.",
      "Add your signature and the words, then drag them into place.",
      "Download the signed copy.",
    ],
    asks: [
      [
        "Is this a legal digital signature?",
        "No. It is a picture of your signature, as on a scanned copy. Some offices ask for ink on paper or a certificate-based digital signature.",
      ],
    ],
  },
  {
    id: "hide-details",
    name: "Hide private details",
    does: "Black out an Aadhaar number, address or account",
    group: "Documents and PDF",
    takes: ["pdf", "image"],
    words: "mask aadhaar hide number redact blackout private details aadhar chupana blur",
    title: "Hide your Aadhaar number and other private details",
    description:
      "Black out numbers and addresses on an ID copy or PDF. What you cover is really removed, not just hidden.",
    steps: ["Add the document.", "Draw a box over each private detail.", "Download the safe copy."],
    asks: [
      ["Can someone take the black box away?", "No. The page is redrawn, so nothing is left under the box."],
      [
        "Which Aadhaar digits should I hide?",
        "The usual masked form hides the first eight and shows the last four. UIDAI also offers an official masked Aadhaar for download.",
      ],
    ],
  },
  {
    id: "pdf-password",
    name: "Add or remove a PDF password",
    does: "Unlock an e-Aadhaar or bank PDF you own",
    group: "Documents and PDF",
    takes: ["pdf"],
    words: "unlock pdf remove password e-aadhaar bank statement protect lock pdf password hatana",
    title: "Remove or add a PDF password",
    description:
      "Forms refuse locked PDFs. Open yours with its password and save a copy without it, or lock a file before you share it.",
    steps: ["Add the PDF.", "Type its password, or choose a new one.", "Download the copy."],
    asks: [
      [
        "What is the e-Aadhaar password?",
        "The first four letters of your name in capitals, then your year of birth. For example, RAVI1998.",
      ],
      ["Can it open a PDF if I don't know the password?", "No. You need the password."],
    ],
  },
  {
    id: "picture-to-text",
    name: "Picture to text",
    does: "Copy the words out of a photo or scan",
    group: "Documents and PDF",
    takes: ["image"],
    words: "ocr image to text photo to word extract text notice screenshot likha hua copy",
    title: "Copy text from a photo, in many languages",
    description: "Get the words out of a notice, a job ad or a scan, then copy them or save them as a Word file.",
    steps: ["Add a clear picture.", "The text is read by an AI service.", "Correct it, then copy it or save it."],
    asks: [
      [
        "Is this private?",
        "This is the one tool that sends your picture to an AI service. Don't use it for ID cards or bank papers.",
      ],
    ],
  },
];

export const toolGroups = ["Photos and signatures", "Documents and PDF"] as const;
export const findTool = (id: string) => tools.find((t) => t.id === id);

/** Suggested after a result: the function, and why it helps now. */
export const nextSteps: Record<ToolId | "resume", [ToolId, string][]> = {
  "passport-photo": [
    ["photo-sheet", "Print 8 or more copies on one sheet and save the studio fee."],
    ["join-images", "Some state forms want the photo and signature in one picture."],
    ["signature", "The same form will ask for your signature too."],
  ],
  signature: [
    ["sign-pdf", "Put this signature on a PDF without printing it."],
    ["join-images", "Join it with your photo when a form wants both in one picture."],
    ["passport-photo", "Make the matching form photo."],
  ],
  "resize-image": [
    ["image-size-kb", "Do the same for many pictures at once."],
    ["photo-sheet", "Print several copies on one sheet."],
    ["images-to-pdf", "Turn it into a PDF."],
  ],
  "crop-image": [
    ["resize-image", "Set exact pixels, cm and KB."],
    ["white-background", "Give the photo a plain background."],
    ["images-to-pdf", "Turn it into a PDF."],
  ],
  "image-size-kb": [
    ["resize-image", "Set exact width and height as well."],
    ["images-to-pdf", "Put the pictures into one PDF."],
    ["convert", "Change the format, even from iPhone HEIC."],
  ],
  "white-background": [
    ["passport-photo", "Now make it an exact passport or form size."],
    ["photo-sheet", "Print several copies on one sheet."],
    ["crop-image", "Crop it to a ratio for a profile."],
  ],
  "photo-sheet": [
    ["passport-photo", "Print your name and date on the photo first."],
    ["signature", "Prepare your signature for the online form."],
    ["join-images", "Join photo and signature in one picture."],
  ],
  "join-images": [
    ["compress-pdf", "Bring the file under the form's limit."],
    ["sign-pdf", "Self-attest the copy: signature, date and words."],
    ["hide-details", "Hide the Aadhaar number before you share it."],
  ],
  convert: [
    ["compress-pdf", "Bring a PDF under an exact KB limit."],
    ["merge-pdf", "Join several files into one PDF."],
    ["sign-pdf", "Sign it without printing."],
  ],
  "images-to-pdf": [
    ["compress-pdf", "Bring it under the form's limit."],
    ["sign-pdf", "Self-attest it: signature, date and words."],
    ["pdf-password", "Lock it before you send it by email."],
  ],
  "merge-pdf": [
    ["compress-pdf", "Joined files are often too large for a form."],
    ["organise-pdf", "Remove or turn single pages."],
    ["sign-pdf", "Self-attest every page."],
  ],
  "organise-pdf": [
    ["compress-pdf", "Bring it under the form's limit."],
    ["merge-pdf", "Join it with other certificates."],
    ["hide-details", "Black out private details before sharing."],
  ],
  "compress-pdf": [
    ["organise-pdf", "Fewer pages make a sharper file. Remove what isn't needed."],
    ["sign-pdf", "Self-attest it: signature, date and words."],
    ["pdf-password", "Lock it before you send it by email."],
  ],
  "sign-pdf": [
    ["compress-pdf", "Bring it under the form's limit."],
    ["hide-details", "Hide the Aadhaar number on an ID copy."],
    ["pdf-password", "Lock it before you send it by email."],
  ],
  "hide-details": [
    ["sign-pdf", "Self-attest the safe copy."],
    ["compress-pdf", "Bring it under the form's limit."],
    ["join-images", "Put both sides of a card on one page."],
  ],
  "pdf-password": [
    ["hide-details", "Hide your Aadhaar number before you share it."],
    ["compress-pdf", "Bring it under the form's limit."],
    ["organise-pdf", "Keep only the page the form needs."],
  ],
  "picture-to-text": [
    ["convert", "Change a scan into another format."],
    ["images-to-pdf", "Put several scans into one PDF."],
    ["crop-image", "Straighten a tilted scan first for better text."],
  ],
  resume: [
    ["compress-pdf", "Some job portals refuse resumes over 300 KB."],
    ["merge-pdf", "Join your resume and certificates in one PDF."],
    ["passport-photo", "Make the photo that the employer's form asks for."],
  ],
};

const simple = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");

/** Finds entries by any words, in any order. The name counts more than the hidden words. */
export function search<T extends { name: string; words: string }>(list: T[], query: string): T[] {
  const want = simple(query)
    .split(/[^\p{L}\p{N}.:]+/u)
    .filter((w) => w.length > 1 && !["to", "in", "the", "my", "for", "ka", "ki", "ko"].includes(w));
  if (!want.length) return [];
  return list
    .map((item) => {
      const name = simple(item.name);
      const words = simple(item.words);
      const score = want.reduce(
        (n, w) => n + (name.includes(w) ? 3 : words.split(" ").some((x) => x === w) ? 2 : words.includes(w) ? 1 : 0),
        0,
      );
      const all = want.every((w) => name.includes(w) || words.includes(w));
      return { item, score: score + (all ? 4 : 0) };
    })
    .filter((x) => x.score > 1)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);
}
