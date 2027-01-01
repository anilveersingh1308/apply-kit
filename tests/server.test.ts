import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultOptions } from "@/lib/options";
import { profileSchema } from "@/lib/schema";
import { estimateTokens, parseJson } from "@/server/ai";
import { basicRead } from "@/server/basic";
import { take } from "@/server/guard";
import { checkLink, htmlToText, isPublicAddress, readJobPage } from "@/server/job-link";
import { joinProfiles, splitText } from "@/server/read";
import { addSignature, fitLinkedIn, neutralTitles } from "@/server/write";
import { POST as jobLink } from "@/app/api/job-link/route";
import { POST as read } from "@/app/api/read/route";
import { POST as tailor } from "@/app/api/tailor/route";
import { POST as write } from "@/app/api/write/route";

const call = (fn: (r: Request) => Promise<Response>, body: unknown, headers: Record<string, string> = {}) =>
  fn(
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
const profile = profileSchema.parse({
  language: "English",
  name: "Asha Verma",
  phone: "+91 90000 00000",
  email: "asha@example.com",
  links: [{ url: "https://linkedin.com/in/asha-example" }],
  experience: [{ title: "Cashier", org: "Corner Shop", start: "2021", end: "present", bullets: ["Billing"] }],
  skills: [{ group: "Office", items: ["Excel", "Billing"] }],
});
const request = {
  profile,
  job: "Position: Store Clerk\nCompany: Green Mart\nBilling and Excel needed.",
  role: "",
  note: "Please sound cheerful",
  options: { ...defaultOptions, docs: ["email", "linkedin"] },
  today: "2026-12-31",
};

describe("job links", () => {
  it.each([
    "http://localhost",
    "http://127.0.0.1/x",
    "http://[::1]/",
    "http://192.168.1.3",
    "http://169.254.169.254/meta",
    "http://2130706433/",
    "http://printer.local",
    "https://user:pw@example.com",
    "https://example.com:8443",
    "ftp://example.com",
  ])("refuses %s", (url) => expect(() => checkLink(url)).toThrow());
  it("accepts a normal page, with or without https", () => {
    expect(checkLink("example.com/jobs/1").href).toBe("https://example.com/jobs/1");
  });
  it("knows private addresses in both forms", () => {
    expect(["10.1.2.3", "100.64.0.1", "::ffff:10.0.0.1", "fd00::1", "fe80::1"].some(isPublicAddress)).toBe(false);
    expect(["8.8.8.8", "2606:4700::1111"].every(isPublicAddress)).toBe(true);
  });
  it("answers a private address politely", async () => {
    const res = await call(jobLink, { url: "http://127.0.0.1:3500" });
    expect(res.status).toBe(422);
  });
  it("prefers the machine-readable job post", () => {
    const data = {
      "@graph": [
        {
          "@type": "JobPosting",
          title: "Nurse &amp; Carer",
          hiringOrganization: { name: "City Hospital" },
          jobLocation: { address: { addressLocality: "Kochi", addressCountry: "IN" } },
          description: "<p>Care for patients</p><ul><li>Night shifts</li></ul>",
        },
      ],
    };
    const text = readJobPage(`<title>x</title><script type="application/ld+json">${JSON.stringify(data)}</script>`);
    expect(text).toContain("Job title: Nurse & Carer\nCompany: City Hospital\nLocation: Kochi, IN");
    expect(text).toContain("Care for patients\n\n- Night shifts");
  });
  it("keeps the text and drops menus and scripts", () => {
    expect(htmlToText("<nav>Menu</nav><h1>Cook</h1><script>bad()</script><p>Fry &#8377;500</p>")).toBe(
      "Cook\nFry ₹500",
    );
  });
  it("is not slowed down by a hostile page", () => {
    const start = Date.now();
    htmlToText("<form ".repeat(150_000) + "<!--".repeat(150_000));
    expect(Date.now() - start).toBeLessThan(2500);
  });
});

describe("limits and origin", () => {
  it("refuses other websites, wrong types and bad data", async () => {
    expect((await call(read, { text: "x".repeat(30) }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await call(read, {}, { "content-type": "text/plain" })).status).toBe(415);
    expect((await call(read, { text: "short" })).status).toBe(400);
    expect((await call(read, { text: "x".repeat(200_000) })).status).toBe(413);
  });
  it("lets a burst through, then slows down, then recovers", () => {
    const now = Date.now();
    expect([1, 2, 3].map(() => take("t", 2, 1, now))).toEqual([true, true, false]);
    expect(take("t", 2, 1, now + 61_000)).toBe(true);
  });
});

describe("when no writing service answers", () => {
  beforeEach(() => vi.stubEnv("AI_PROVIDERS", "none"));
  afterEach(() => vi.unstubAllEnvs());

  it("still makes a resume and messages from the person's own words", async () => {
    const t = await (await call(tailor, request)).json();
    expect(t).toMatchObject({ engine: "basic", reviewed: false, job: { title: "Store Clerk", company: "Green Mart" } });
    expect(t.resume.profile.experience[0].org).toBe("Corner Shop");
    const w = await (await call(write, request)).json();
    expect(w.basic).toEqual(["email", "linkedin"]);
    expect(w.messages[0].body).toContain("Store Clerk at Green Mart");
    expect(w.messages[0].body).toContain("+91 90000 00000");
    expect(JSON.stringify(w)).not.toContain("cheerful");
  });

  it("reads a plain resume by its headings", () => {
    const p = basicRead(
      "ASHA VERMA\nasha@example.com | +91 90000 00000\n\nEXPERIENCE\nCashier at Corner Shop 2021 - present\n• Handled billing\n  for two counters\nEDUCATION\nB.Com, City College 2016 - 2019\nSKILLS\nOffice: Excel, Tally",
    );
    expect(p).toMatchObject({
      name: "ASHA VERMA",
      email: "asha@example.com",
      experience: [
        {
          title: "Cashier",
          org: "Corner Shop",
          start: "2021",
          end: "present",
          bullets: ["Handled billing for two counters"],
        },
      ],
      education: [{ degree: "B.Com", school: "City College" }],
      skills: [{ group: "Office", items: ["Excel", "Tally"] }],
    });
  });
});

describe("requests to the writing service", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("never include the phone, email or links, and move on when a model is full", async () => {
    vi.stubEnv("AI_PROVIDERS", "groq");
    vi.stubEnv("GROQ_API_KEY", "test");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const sent: { model: string; body: string }[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const body = String(init.body);
      const model = JSON.parse(body).model;
      sent.push({ model, body });
      if (sent.length === 1) return new Response("{}", { status: 429, headers: { "retry-after": "60" } });
      const content = body.includes("strict fact checker")
        ? '{"edits":[]}'
        : '{"facts":["Cashier"],"email":{"subject":"Clerk","body":"Dear Hiring Manager,\\n\\nI am a cashier.\\n\\nAsha Verma"},"linkedin":{"body":"Hello, I am a cashier at Corner Shop."}}';
      return Response.json({ choices: [{ message: { content } }] });
    });
    const w = await (await call(write, request)).json();
    expect(w).toMatchObject({ basic: [], reviewed: true });
    expect(sent[1].model).not.toBe(sent[0].model);
    for (const s of sent) expect(s.body).not.toMatch(/90000 00000|asha@example|asha-example/);
    expect(w.messages[0].body).toBe(
      "Dear Hiring Manager,\n\nI am a cashier.\n\nAsha Verma\n+91 90000 00000\nasha@example.com\nlinkedin.com/in/asha-example",
    );
  });
});

it("repairs small slips in AI answers", () => {
  expect(parseJson("<think>hm</think>```json\n{'a': [1, 2,],}\n```")).toEqual({ a: [1, 2] });
  expect(() => parseJson("Sorry")).toThrow();
  expect(estimateTokens("नमस्ते")).toBeGreaterThan(estimateTokens("namast"));
});

it("splits long resumes without losing a word", () => {
  const text = Array.from({ length: 900 }, (_, i) => `Line ${i} of a very long resume`).join("\n");
  const parts = splitText(text, 5000);
  expect(parts.every((p) => p.length <= 5000)).toBe(true);
  expect(parts.join("\n")).toBe(text);
  const joined = joinProfiles([
    profile,
    profileSchema.parse({ name: "Other", skills: [{ group: "Office", items: ["Excel", "Tally"] }] }),
  ]);
  expect(joined.name).toBe("Asha Verma");
  expect(joined.skills).toEqual([{ group: "Office", items: ["Excel", "Billing", "Tally"] }]);
});

it("does not guess Mr or Ms", () => {
  expect(neutralTitles("Dear Ms. Rao,", "I am Kavita Rao, Founder")).toBe("Dear Kavita Rao,");
  expect(neutralTitles("Dear Ms. Rao,", "Contact Ms. Kavita Rao")).toBe("Dear Ms. Rao,");
  expect(neutralTitles("Dear Sir,", "Send resume to us")).toBe("Dear Sir or Madam,");
  expect(neutralTitles("Dear Sir,", "Contact Mr. Khan")).toBe("Dear Sir,");
});

it("keeps LinkedIn notes within the limit and signatures single", () => {
  expect(fitLinkedIn(`${"A useful sentence here. ".repeat(20)}`).length).toBeLessThanOrEqual(300);
  const once = addSignature({ id: "email", subject: "", body: "Hi\nAsha Verma" }, profile);
  expect(addSignature(once, profile)).toEqual(once);
  const unnamed = addSignature({ id: "email", subject: "", body: "Hello.\n\nThank you." }, profile);
  expect(unnamed.body).toContain("Thank you.\n\nAsha Verma\n+91 90000 00000");
});
