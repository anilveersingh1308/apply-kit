import { describe, expect, it } from "vitest";
import { duration } from "@/lib/duration";
import { applyEdits, checkClaims, checkKit, checkText, supported } from "@/lib/facts";
import { followUpDate } from "@/lib/options";
import { emptyProfile, mergeResume, safeUrl, tidyName, withoutFacts } from "@/lib/profile";
import { canDraw, fileName } from "@/lib/render/look";
import { contactHref, contactPiece, printable } from "@/lib/resume";
import { messagesSchema, profileSchema, resumeSchema, tailorSchema, type Profile } from "@/lib/schema";
import { reminder, whatsappNumber } from "@/lib/send";

const person: Profile = profileSchema.parse({
  language: "English",
  name: "Asha Verma",
  email: "asha@example.com",
  experience: [
    { title: "Cashier", org: "Corner Shop", start: "March 2021", end: "present", bullets: ["Handled 200 bills a day"] },
    { title: "Helper", org: "Bakery", start: "2019", end: "2021", bullets: ["Packed orders"] },
  ],
  projects: [
    { name: "Stock sheet", bullets: ["Made an Excel sheet for stock"] },
    { name: "Old blog", bullets: ["Wrote posts"] },
  ],
  education: [{ degree: "B.Com", school: "City College", start: "2016", end: "2019", score: "71%" }],
  skills: [{ group: "Office", items: ["Excel", "Billing"] }],
  certifications: [{ name: "Tally", issuer: "NIIT" }],
});
const tailored = (resume: object, more: object = {}) => tailorSchema.parse({ language: "English", resume, ...more });

describe("the resume keeps the person's own facts", () => {
  it("ignores changed titles, unknown entries and dropped jobs", () => {
    const { resume } = mergeResume(
      person,
      tailored({
        headline: "Store Manager",
        experience: [
          { i: 0, title: "Head of Sales", start: "2010", bullets: ["Handled 200 bills a day at the till."] },
          { i: 7, title: "CEO", bullets: ["Ran the company"] },
        ],
      }),
    );
    expect(resume.profile.experience.map((e) => [e.title, e.org, e.start])).toEqual([
      ["Cashier", "Corner Shop", "March 2021"],
      ["Helper", "Bakery", "2019"],
    ]);
    expect(resume.profile.experience[0].bullets).toEqual(["Handled 200 bills a day at the till"]);
    expect(resume.profile.experience[1].bullets).toEqual(["Packed orders"]);
  });

  it("removes skills nobody mentioned and offers them instead", () => {
    const { resume, suggestedSkills } = mergeResume(
      person,
      tailored({ skills: [{ group: "Tools", items: ["Excel", "Google Analytics", "Billing"] }] }),
    );
    expect(resume.profile.skills).toEqual([{ group: "Tools", items: ["Excel", "Billing"] }]);
    expect(suggestedSkills).toEqual(["Google Analytics"]);
  });

  it("adds a course from the note only when the note names it", () => {
    const draft = tailored({
      fromNote: {
        certifications: [
          { name: "Digital Marketing", issuer: "Skill India" },
          { name: "First Aid", issuer: "Red Cross" },
        ],
      },
    });
    const names = (note: string) => mergeResume(person, draft, note).resume.profile.certifications.map((c) => c.name);
    expect(names("I finished Digital Marketing from Skill India")).toEqual(["Digital Marketing", "Tally"]);
    expect(names("")).toEqual(["Tally"]);
  });

  it("reports projects that were left out", () => {
    const { resume, leftOut } = mergeResume(person, tailored({ projects: [{ i: 0, bullets: [] }] }));
    expect(resume.profile.projects.map((p) => p.name)).toEqual(["Stock sheet"]);
    expect(leftOut.projects).toEqual([1]);
  });

  it("translates words but never the numbers in dates", () => {
    const draft = tailorSchema.parse({
      language: "German",
      resume: {
        experience: [
          { i: 0, title: "Kassiererin", start: "März 2021", end: "heute", bullets: ["200 Kassenvorgänge täglich"] },
          { i: 1, title: "Aushilfe", start: "2017", end: "2021", bullets: [] },
        ],
      },
    });
    const [first, second] = mergeResume(person, draft).resume.profile.experience;
    expect([first.title, first.start, first.end]).toEqual(["Kassiererin", "März 2021", "heute"]);
    expect(second.start).toBe("2019");
  });

  it("removes duplicate skill labels and supplies defaults for resumes saved before the editor", () => {
    const source = profileSchema.parse({
      ...person,
      skills: [{ group: "Digital Marketing", items: ["Digital Marketing"] }],
    });
    const { resume } = mergeResume(
      source,
      tailored({ skills: [{ group: "Digital Marketing", items: ["Digital Marketing"] }] }),
    );
    expect(resume.profile.skills).toEqual([{ group: "", items: ["Digital Marketing"] }]);
    const old = resumeSchema.parse({ profile: person, order: ["summary"], headings: {} });
    expect(old.custom).toEqual([]);
    expect(old.photo).toBe("");
  });

  it("keeps custom sections, hides removed sections and removes blank lines from exports", () => {
    const resume = resumeSchema.parse({
      profile: person,
      order: ["experience", "custom-1"],
      headings: { "custom-1": "Volunteer work" },
      custom: [{ id: "custom-1", items: ["", "Garden coordinator"] }],
    });
    const output = printable(resume);
    expect(output.profile.experience).toEqual(person.experience);
    expect(output.profile.projects).toEqual([]);
    expect(output.custom).toEqual([{ id: "custom-1", items: ["Garden coordinator"] }]);
  });

  it("links valid custom email, phone and website contacts without accepting unsafe protocols", () => {
    expect(contactPiece("hello@example.com").href).toBe("mailto:hello@example.com");
    expect(contactPiece("+91 90000 00000").href).toBe("tel:+919000000000");
    expect(contactPiece("https://example.com").href).toContain("https://example.com");
    expect(contactHref("javascript:alert(1)")).toBeNull();
  });
});

it("never sends the parts that were switched off", () => {
  const sent = JSON.stringify(withoutFacts(person, new Set(["experience.1", "projects.1", "skills.0"])));
  expect(sent).toContain("Corner Shop");
  expect(sent).not.toMatch(/Bakery|Old blog|Excel"/);
});

describe("checks before sending", () => {
  const facts = "Handled 200 bills. Raised 1,50,000 rupees. asha@example.com";
  it("flags unknown numbers, addresses and blanks", () => {
    const found = checkText("Email", "Grew sales by 35% for [Company]. Write to boss@other.example.", facts);
    expect(found.map((c) => c.value)).toEqual(["35%", "boss@other.example", "[Company]"]);
  });
  it("accepts known numbers however they are grouped or written", () => {
    expect(checkText("Email", "200 bills, ₹150,000, 3 projects, a 10 minute call, asha@example.com", facts)).toEqual(
      [],
    );
    expect(checkText("Email", "२०० बिल", facts)).toEqual([]);
  });
  it("flags invented duties and results but not other words for the same fact", () => {
    const own = "Lead a team of 9. Cut food waste by 18%.";
    expect(checkClaims("Email", "I led a team of nine. I reduced waste.", own)).toEqual([]);
    expect(checkClaims("Email", "I negotiated supplier contracts.", own)).toHaveLength(1);
    expect(checkClaims("Letter", "I wrote titles, which increased traffic.", own)).toHaveLength(1);
    expect(checkClaims("Letter", "My course covered paid campaigns.", own)).toHaveLength(1);
  });
  it("knows how long the person has worked", () => {
    const kit = {
      resume: null,
      messages: [
        { id: "email" as const, subject: "", body: "I have 5.5 years of billing work and 9 years in finance." },
      ],
      source: person,
      jobText: "",
      note: "",
      createdAt: "2026-12-31T08:00:00Z",
    };
    expect(checkKit(kit, (x) => x).map((c) => c.value)).toEqual(["9 years"]);
  });
});

it("matches skills by meaning-bearing words only", () => {
  expect(supported("Excel skills", "Made an Excel sheet")).toBe(true);
  expect(supported("dashboard development", "Developed dashboards for the office")).toBe(true);
  expect(supported("Canva", "Digital Marketing course")).toBe(false);
});

describe("corrections from the second reader", () => {
  const text = "Dear Sir,\n\nAt Copper Kitchen I led nine people. I tracked clicks.\n\n- Excel";
  it("removes a whole sentence", () => {
    expect(applyEdits(text, [{ find: "I tracked clicks.", replace: "" }])).not.toContain("clicks");
  });
  it("refuses to leave half a sentence behind", () => {
    expect(applyEdits(text, [{ find: "At Copper", replace: "" }])).toBe(text);
    expect(applyEdits(text, [{ find: "At Copper Kitchen", replace: "Since my email, I led" }])).toBe(text);
    expect(applyEdits(text, [{ find: "led nine", replace: "worked with nine" }])).toContain(
      "I worked with nine people.",
    );
  });
});

it("works out time in a job from its dates", () => {
  const today = new Date("2026-12-31T12:00:00");
  expect(duration("June 2022", "present", today)).toBe("4.5 years");
  expect(duration("2020", "2022", today)).toBe("about 2 years");
  expect(duration("03/2026", "12/2026", today)).toBe("10 months");
  expect(duration("last summer", "present", today)).toBe("");
});

it("accepts answers keyed by document or as a list, and drops broken ones", () => {
  const read = (v: unknown) => messagesSchema.parse(v).messages.map((m) => m.id);
  expect(read({ facts: [], email: { subject: "Hi", body: "Text" }, whatsapp: "Hello" })).toEqual(["email", "whatsapp"]);
  expect(
    read({
      messages: [
        { id: "linkedin", body: "Hi" },
        { id: "poem", body: "x" },
      ],
    }),
  ).toEqual(["linkedin"]);
  expect(read(null)).toEqual([]);
});

it("survives a badly shaped profile", () => {
  expect(profileSchema.parse({ name: null, skills: "Excel", experience: [null, { title: 5 }] })).toMatchObject({
    ...emptyProfile,
    experience: [{ title: "5", bullets: [] }],
  });
});

it("opens only safe links", () => {
  expect(safeUrl("linkedin.com/in/asha")).toBe("https://linkedin.com/in/asha");
  expect(safeUrl("javascript:alert(1)")).toBeNull();
});

it("tidies names typed in capitals only", () => {
  expect(tidyName("ASHA O'NEIL-VERMA")).toBe("Asha O'Neil-Verma");
  expect(tidyName("Ronald McDonald")).toBe("Ronald McDonald");
});

it("chooses a direct PDF only for letters the font has", () => {
  expect(canDraw("Łukasz Αθήνα Привет ₹5,000 – “ok”")).toBe(true);
  expect(canDraw("अनिल")).toBe(false);
  expect(canDraw("李雷")).toBe(false);
  expect(fileName("Asha Verma", "Clerk (m/w/d)", "Resume")).toBe("Asha_Verma_Clerk_Resume");
});

it("moves weekend follow-ups to Monday", () => {
  expect(followUpDate("2026-12-31T10:00:00", "follow_up_1")?.toDateString()).toBe("Tue Jan 05 2027");
  expect(followUpDate("2027-01-04T10:00:00", "follow_up_1")?.toDateString()).toBe("Mon Jan 11 2027");
  expect(followUpDate("2027-01-04T10:00:00", "email")).toBeNull();
});

it("uses a WhatsApp number only when the country is certain", () => {
  const job = tailorSchema.parse({ job: { contactPhone: "98765 43210", countryCode: "IN" } }).job;
  expect(whatsappNumber(job)).toBe("919876543210");
  expect(whatsappNumber({ ...job, countryCode: "US" })).toBe("");
  expect(whatsappNumber({ ...job, countryCode: "", contactPhone: "+49 151 2345678" })).toBe("491512345678");
});

it("writes a calendar reminder with lines the format allows", async () => {
  const m = { id: "follow_up_1" as const, subject: "Re: Job; urgent, please", body: "नमस्ते ".repeat(40) };
  const kit = { id: "k1", job: { ...tailorSchema.parse({}).job, title: "Clerk" } } as never;
  const text = await reminder(kit, m, new Date(2027, 0, 5)).text();
  expect(text).toContain("DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270106");
  expect(text.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  expect(text.replace(/\r\n /g, "")).toContain("Job\\; urgent\\, please");
});
