/** Upload rules of real forms. Each was read on the given date in the document linked as `source`. */
export type FileSpec = {
  id: string;
  name: string;
  kind: "photo" | "signature" | "thumb" | "declaration" | "pdf" | "image";
  /** Exact size in pixels, or in millimetres with a density. */
  px?: [number, number];
  mm?: [number, number];
  dpi?: number;
  minKB?: number;
  maxKB?: number;
  optional?: boolean;
  /** Share of the photo's height the head should fill. */
  head?: number;
  tips: string[];
};
export type Form = {
  id: string;
  name: string;
  short: string;
  group: "Bank and insurance" | "Government exams" | "Entrance exams" | "ID and travel" | "Jobs and profiles" | "Other";
  words: string;
  files: FileSpec[];
  /** Said before anything else, such as a photo that is taken inside the form. */
  first?: string;
  /** The rules forbid edited photos, so background and name tools are off. */
  noEdits?: string;
  cycle: string;
  source: string;
  sure: boolean;
};

const white = "Plain white background, face straight, both ears visible.";
const blackInk = "Black ink on plain white paper. Don't sign in capital letters.";

const bankFiles: FileSpec[] = [
  {
    id: "photo",
    name: "Photo",
    kind: "photo",
    px: [200, 230],
    minKB: 20,
    maxKB: 50,
    tips: ["Light background. No cap or dark glasses.", "You also take a live photo in the form, so look the same."],
  },
  { id: "signature", name: "Signature", kind: "signature", px: [140, 60], minKB: 10, maxKB: 20, tips: [blackInk] },
  {
    id: "thumb",
    name: "Left thumb impression",
    kind: "thumb",
    px: [240, 240],
    dpi: 200,
    minKB: 20,
    maxKB: 50,
    tips: ["Black or blue ink on white paper."],
  },
  {
    id: "declaration",
    name: "Handwritten declaration",
    kind: "declaration",
    px: [800, 400],
    dpi: 200,
    minKB: 50,
    maxKB: 100,
    tips: [
      "Write it yourself, in English, in black ink. Not in capital letters.",
      "Copy the exact words from the notice.",
    ],
  },
];

export const forms: Form[] = [
  {
    id: "ibps",
    name: "IBPS bank exams",
    short: "IBPS",
    group: "Bank and insurance",
    words: "ibps po mt clerk csa so rrb bank bharti banking",
    files: [
      ...bankFiles,
      {
        id: "certificate",
        name: "Class 10 certificate",
        kind: "pdf",
        maxKB: 500,
        optional: true,
        tips: ["PDF, A4 pages, easy to read."],
      },
    ],
    cycle: "PO/MT XVI, 2026",
    source: "https://www.ibps.in/",
    sure: true,
  },
  {
    id: "sbi",
    name: "SBI PO",
    short: "SBI",
    group: "Bank and insurance",
    words: "sbi po clerk state bank india bank",
    files: bankFiles,
    cycle: "PO 2026",
    source: "https://sbi.co.in/web/careers",
    sure: true,
  },
  {
    id: "lic",
    name: "LIC AAO",
    short: "LIC",
    group: "Bank and insurance",
    words: "lic aao ado insurance bima",
    files: bankFiles.filter((f) => f.id !== "signature"),
    first: "We couldn't confirm the signature size for LIC. Look for it in the notice.",
    cycle: "AAO 2025",
    source: "https://licindia.in/",
    sure: true,
  },
  {
    id: "ssc",
    name: "SSC exams",
    short: "SSC",
    group: "Government exams",
    words: "ssc cgl chsl mts gd constable staff selection commission",
    first:
      "SSC doesn't accept an uploaded photo. You take a live photo inside the form: plain background, no cap, mask or glasses.",
    files: [
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [60, 20],
        dpi: 200,
        minKB: 10,
        maxKB: 20,
        tips: [blackInk, "About 6 cm wide and 2 cm high. Blurred or tiny signatures are rejected."],
      },
    ],
    cycle: "CHSL 2026",
    source: "https://ssc.gov.in/api/attachment/downloaded?fileName=Notice_of_adv_chsl_2026.pdf&location=NoticeBoards",
    sure: true,
  },
  {
    id: "upsc",
    name: "UPSC exams",
    short: "UPSC",
    group: "Government exams",
    words: "upsc ias ips civil services nda cds capf",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        mm: [35, 45],
        dpi: 300,
        minKB: 20,
        maxKB: 200,
        head: 0.8,
        tips: [
          "Your face should fill about three quarters of the photo.",
          white,
          "The live photo in the form is compared with this one.",
        ],
      },
      {
        id: "signature",
        name: "Three signatures in one picture",
        kind: "signature",
        px: [350, 500],
        minKB: 20,
        maxKB: 100,
        tips: [
          "Sign three times, one below the other, with space between.",
          "Black ink on plain white paper without lines.",
        ],
      },
    ],
    cycle: "2026",
    source: "https://upsconline.nic.in/caf/assets/PDF/instruction-photo-signature-upload-upsc.pdf",
    sure: true,
  },
  {
    id: "railway",
    name: "Railway (RRB) exams",
    short: "Railway",
    group: "Government exams",
    words: "rrb railway ntpc group d alp technician je rail bharti",
    files: [
      { id: "photo", name: "Photo", kind: "photo", mm: [35, 45], dpi: 200, minKB: 30, maxKB: 70, tips: [white] },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [50, 20],
        dpi: 200,
        minKB: 30,
        maxKB: 70,
        tips: [blackInk],
      },
    ],
    cycle: "2026",
    source: "https://www.rrbapply.gov.in/",
    sure: false,
  },
  {
    id: "ctet",
    name: "CTET",
    short: "CTET",
    group: "Government exams",
    words: "ctet teacher eligibility test tet shikshak",
    files: [
      { id: "photo", name: "Photo", kind: "photo", mm: [35, 45], dpi: 200, minKB: 10, maxKB: 100, tips: [white] },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [35, 15],
        dpi: 200,
        minKB: 3,
        maxKB: 30,
        tips: [blackInk],
      },
    ],
    cycle: "September 2026",
    source: "https://ctet.nic.in/document/ctet-sept-2026-information-bulletin/",
    sure: true,
  },
  {
    id: "uppsc",
    name: "UPPSC",
    short: "UPPSC",
    group: "Government exams",
    words: "uppsc pcs up psc otr uttar pradesh",
    files: [
      { id: "photo", name: "Photo", kind: "photo", mm: [50, 60], dpi: 200, maxKB: 49, tips: [white] },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [60, 30],
        dpi: 200,
        maxKB: 29,
        tips: ["Full signature, not initials or capital letters."],
      },
    ],
    cycle: "OTR guide, 2022",
    source: "https://uppsc.up.nic.in/CMS/OTR_DOC/OTR_PHOTO_INSTRUCTION.pdf",
    sure: true,
  },
  {
    id: "neet",
    name: "NEET UG",
    short: "NEET",
    group: "Entrance exams",
    words: "neet ug medical mbbs nta doctor",
    noEdits:
      "NEET rejects photos that look computer-made, so background and name tools are off. Use a photo taken against a white wall.",
    first: "You also take a live photo inside the form.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        mm: [35, 45],
        dpi: 300,
        minKB: 10,
        maxKB: 200,
        head: 0.8,
        tips: ["Your face should fill 80% of the photo, ears visible, white background."],
      },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [35, 15],
        dpi: 300,
        minKB: 10,
        maxKB: 100,
        tips: [blackInk],
      },
      {
        id: "fingers",
        name: "Left and right hand impressions",
        kind: "thumb",
        px: [1000, 700],
        minKB: 50,
        maxKB: 200,
        tips: [
          "Fingers and thumbs of both hands on one white sheet.",
          "The bulletin gives two size ranges. This fits both.",
        ],
      },
      { id: "class10", name: "Class 10 certificate", kind: "pdf", minKB: 50, maxKB: 300, tips: ["PDF, easy to read."] },
      {
        id: "address",
        name: "Address proof",
        kind: "pdf",
        minKB: 50,
        maxKB: 300,
        tips: ["Present and permanent address in one PDF."],
      },
      {
        id: "category",
        name: "Category certificate",
        kind: "pdf",
        minKB: 50,
        maxKB: 300,
        optional: true,
        tips: ["Only if it applies to you."],
      },
    ],
    cycle: "2026",
    source: "https://neet.nta.nic.in/document/information-bulletin-english/",
    sure: true,
  },
  {
    id: "cuet",
    name: "CUET UG",
    short: "CUET",
    group: "Entrance exams",
    words: "cuet ug nta university admission",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        mm: [35, 45],
        dpi: 300,
        minKB: 10,
        maxKB: 200,
        head: 0.8,
        tips: ["Your face should fill 80% of the photo, ears visible, white background."],
      },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [35, 15],
        dpi: 300,
        minKB: 10,
        maxKB: 50,
        tips: [blackInk],
      },
      {
        id: "id",
        name: "ID proof",
        kind: "image",
        minKB: 10,
        maxKB: 200,
        optional: true,
        tips: ["JPG. Needed only if you don't use Aadhaar or DigiLocker."],
      },
    ],
    cycle: "2026",
    source: "https://cuet.nta.nic.in/",
    sure: true,
  },
  {
    id: "jee",
    name: "JEE Main",
    short: "JEE",
    group: "Entrance exams",
    words: "jee main engineering nta iit nit btech",
    first: "You also take a live photo inside the form.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        mm: [35, 45],
        dpi: 300,
        minKB: 10,
        maxKB: 200,
        head: 0.8,
        tips: ["Your face should fill 80% of the photo, ears visible, white background."],
      },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [35, 15],
        dpi: 300,
        minKB: 10,
        maxKB: 100,
        tips: [blackInk],
      },
      { id: "class10", name: "Class 10 certificate", kind: "pdf", minKB: 50, maxKB: 300, tips: ["PDF, easy to read."] },
    ],
    cycle: "2027",
    source: "https://jeemain.nta.nic.in/document/information-bulletin-2027/",
    sure: false,
  },
  {
    id: "gate",
    name: "GATE",
    short: "GATE",
    group: "Entrance exams",
    words: "gate mtech psu iit engineering",
    first: "You also take a live photo inside the form.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        px: [420, 540],
        minKB: 5,
        maxKB: 600,
        head: 0.65,
        tips: ["White background. Your face should fill 60 to 70%."],
      },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        px: [560, 170],
        minKB: 3,
        maxKB: 300,
        tips: ["Black or dark blue ink. Fill most of the box. No capital letters."],
      },
    ],
    cycle: "2027",
    source: "https://gate2027.iitm.ac.in/photograph_and_signature",
    sure: true,
  },
  {
    id: "pan",
    name: "PAN card (Protean)",
    short: "PAN",
    group: "ID and travel",
    words: "pan card income tax nsdl protean uti form 49a 93",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        mm: [25, 35],
        dpi: 200,
        maxKB: 20,
        tips: ["Colour photo, plain background."],
      },
      {
        id: "signature",
        name: "Signature",
        kind: "signature",
        mm: [45, 20],
        dpi: 200,
        maxKB: 10,
        tips: ["Sign inside the box shape, in black ink."],
      },
      {
        id: "proof",
        name: "ID, address and birth proof",
        kind: "pdf",
        maxKB: 300,
        tips: ["The limit is 300 KB for each page."],
      },
    ],
    cycle: "Online form with digital signature, read December 2026",
    source: "https://tin.tin.proteantech.in/pan/form49Adsc.html",
    sure: true,
  },
  {
    id: "passport-india",
    name: "Indian passport photo",
    short: "Passport",
    group: "ID and travel",
    words: "passport seva india icao photo psk",
    noEdits: "The passport office says photos must not be altered by software, so background and name tools are off.",
    first:
      "At a Passport Seva Kendra your photo is taken for you. You need this file mainly for applications made elsewhere, such as at an embassy.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        px: [630, 810],
        dpi: 300,
        head: 0.82,
        tips: ["White background. Your face should fill 80 to 85%.", "No glasses glare, no smile, eyes open."],
      },
    ],
    cycle: "Read December 2026",
    source:
      "https://mportal.passportindia.gov.in/pdf/Guidelines_for_ICAO_Compliant_Photographs_for_Passport_Applications.pdf",
    sure: true,
  },
  {
    id: "evisa-india",
    name: "Indian e-Visa",
    short: "India e-Visa",
    group: "ID and travel",
    words: "india evisa tourist visa foreigner",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        px: [600, 600],
        minKB: 10,
        maxKB: 1000,
        tips: ["Square, white background, full face."],
      },
      {
        id: "passport",
        name: "Passport page",
        kind: "pdf",
        minKB: 10,
        maxKB: 300,
        tips: ["The page with your photo and details."],
      },
    ],
    cycle: "Read December 2026",
    source: "https://indianvisaonline.gov.in/evisa/images/SampleForm.pdf",
    sure: true,
  },
  {
    id: "us-visa",
    name: "US visa and Green Card lottery",
    short: "US visa",
    group: "ID and travel",
    words: "us usa visa ds-160 dv lottery green card america",
    noEdits: "US photos must not be changed digitally, so background and name tools are off.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        px: [600, 600],
        dpi: 300,
        maxKB: 240,
        head: 0.6,
        tips: ["Square, white or off-white background, taken in the last 6 months.", "No glasses."],
      },
    ],
    cycle: "Read December 2026",
    source:
      "https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos/digital-image-requirements.html",
    sure: true,
  },
  {
    id: "uk-visa",
    name: "UK visa photo",
    short: "UK visa",
    group: "ID and travel",
    words: "uk united kingdom britain visa england",
    noEdits:
      "UK photos must not be changed with software, so background and name tools are off. For a UK passport, upload the uncropped original instead.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        px: [900, 1125],
        minKB: 50,
        maxKB: 6000,
        tips: ["Plain light background, head and shoulders."],
      },
    ],
    cycle: "February 2026",
    source: "https://www.gov.uk/guidance/how-to-take-a-photo-for-a-visa-application-or-permission",
    sure: true,
  },
  {
    id: "schengen",
    name: "Schengen visa photo (35 × 45 mm)",
    short: "Schengen",
    group: "ID and travel",
    words: "schengen europe france germany italy spain visa 35x45",
    noEdits: "Visa photos should not be edited, so background and name tools are off.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        mm: [35, 45],
        dpi: 600,
        head: 0.76,
        tips: [
          "Light plain background. Chin to top of head: 32 to 36 mm.",
          "Usually handed in on paper. Use “Print photos on a sheet” next.",
        ],
      },
    ],
    cycle: "France, read December 2026",
    source: "https://france-visas.gouv.fr/",
    sure: true,
  },
  {
    id: "canada-pr",
    name: "Canada PR photo",
    short: "Canada PR",
    group: "ID and travel",
    words: "canada pr permanent resident immigration ircc",
    noEdits: "Canada asks for a photo taken by a professional, so background and name tools are off.",
    files: [
      {
        id: "photo",
        name: "Photo",
        kind: "photo",
        px: [1430, 2000],
        maxKB: 4000,
        head: 0.5,
        tips: ["White background, less than 12 months old, taken by a photographer."],
      },
    ],
    cycle: "Read December 2026",
    source: "https://www.canada.ca/en/immigration-refugees-citizenship/services/permanent-residents/card/photos.html",
    sure: true,
  },
  {
    id: "linkedin",
    name: "LinkedIn profile",
    short: "LinkedIn",
    group: "Jobs and profiles",
    words: "linkedin profile photo banner cover job",
    files: [
      {
        id: "photo",
        name: "Profile photo",
        kind: "photo",
        px: [800, 800],
        maxKB: 8000,
        head: 0.6,
        tips: ["Your face should fill about 60% of the circle."],
      },
      {
        id: "banner",
        name: "Banner",
        kind: "image",
        px: [1584, 396],
        maxKB: 8000,
        optional: true,
        tips: ["Keep the lower left empty. Your photo covers it."],
      },
      {
        id: "resume",
        name: "Resume",
        kind: "pdf",
        maxKB: 2000,
        optional: true,
        tips: ["PDF under 2 MB is recommended."],
      },
    ],
    cycle: "Read December 2026",
    source: "https://www.linkedin.com/help/linkedin/answer/a550032",
    sure: true,
  },
  {
    id: "naukri",
    name: "Naukri resume",
    short: "Naukri",
    group: "Jobs and profiles",
    words: "naukri resume cv job portal upload",
    files: [
      {
        id: "resume",
        name: "Resume",
        kind: "pdf",
        maxKB: 300,
        tips: ["PDF or Word, up to 300 KB in Naukri's CV service."],
      },
    ],
    cycle: "Read December 2026",
    source: "https://resume.naukri.com/cv-submission",
    sure: true,
  },
  {
    id: "nats",
    name: "NATS apprenticeship",
    short: "NATS",
    group: "Jobs and profiles",
    words: "nats apprentice apprenticeship training naps",
    files: [
      { id: "degree", name: "Degree or provisional certificate", kind: "pdf", maxKB: 999, tips: ["PDF under 1 MB."] },
    ],
    cycle: "Read December 2026",
    source: "https://nats.education.gov.in/student_register.php",
    sure: true,
  },
];

export const formGroups = [...new Set(forms.map((f) => f.group))];
export const findForm = (id: string) => forms.find((f) => f.id === id);

/** The finished size in pixels. Null means the shape is free and only the file size matters. */
export function specPixels(s: FileSpec): [number, number] | null {
  if (s.px) return s.px;
  if (!s.mm) return null;
  const dpi = s.dpi ?? 200;
  return [Math.round((s.mm[0] / 25.4) * dpi), Math.round((s.mm[1] / 25.4) * dpi)];
}

export function specText(s: FileSpec): string {
  const mb = (kb: number) => (kb >= 1000 && kb % 500 === 0 ? `${kb / 1000} MB` : `${kb} KB`);
  const size = s.mm ? `${s.mm[0] / 10} × ${s.mm[1] / 10} cm` : s.px ? `${s.px[0]} × ${s.px[1]} px` : "";
  let weight = "";
  if (s.minKB && s.maxKB) weight = `${s.minKB} to ${mb(s.maxKB)}`;
  else if (s.maxKB) weight = `up to ${mb(s.maxKB)}`;
  else if (s.minKB) weight = `at least ${s.minKB} KB`;
  return [s.kind === "pdf" ? "PDF" : "JPG", size, weight].filter(Boolean).join(", ");
}
