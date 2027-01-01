// Walks through the running app at three widths with canned AI answers. Needs `npm run build` and `npm start` first.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import { extractLinks, extractText, extractTextItems, getDocumentProxy } from "unpdf";

const base = process.env.BASE ?? "http://localhost:3500";
const shots = ".local/shots";
mkdirSync(shots, { recursive: true });

let passed = 0;
const failed = [];
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else {
    failed.push(name);
    console.log(`FAIL ${name} ${detail}`);
  }
};

const profile = {
  language: "English",
  name: "Priya Nair",
  headline: "Shift Supervisor",
  email: "priya.nair@example.com",
  phone: "+91 90000 00000",
  location: "Pune, India",
  links: [{ label: "LinkedIn", url: "https://www.linkedin.com/in/priya-example" }],
  summary: "Shift supervisor in a busy restaurant.",
  experience: [
    {
      title: "Shift Supervisor",
      org: "Copper Pot Kitchen",
      location: "Pune",
      start: "June 2022",
      end: "present",
      bullets: ["Lead a team of 9", "Cut food waste by 18%"],
    },
    {
      title: "Server",
      org: "Copper Pot Kitchen",
      location: "Pune",
      start: "2020",
      end: "2022",
      bullets: ["Served up to 60 guests in a shift"],
    },
  ],
  projects: [
    { name: "Menu website", url: "https://menu.example.com", tech: "HTML", bullets: ["Made a one-page menu"] },
  ],
  education: [
    {
      degree: "B.Com",
      school: "Savitribai Phule Pune University",
      location: "",
      start: "2017",
      end: "2020",
      score: "68%",
    },
  ],
  skills: [{ group: "Operations", items: ["Stock control", "Team rota"] }],
  certifications: [{ name: "Food Safety Supervisor", issuer: "FoSTaC", date: "2022" }],
  extras: [{ heading: "Languages", items: ["English", "Hindi"] }],
};
const order = ["summary", "skills", "experience", "projects", "education", "certifications", "extras"];
const job = {
  title: "Assistant Store Manager",
  company: "Fernleaf Home & Living",
  contactName: "Neha Kulkarni",
  contactEmail: "careers@fernleaf.example.com",
  contactPhone: "98765 43210",
  location: "Pune",
  countryCode: "IN",
  deadline: "20 January",
  howToApply: "By email",
};
const tailorAnswer = (p, extra = {}) => ({
  engine: "ai",
  reviewed: true,
  language: "English",
  job,
  match: {
    strong: [{ need: "Lead a team", proof: "Leads a team of 9" }],
    gaps: [{ need: "Retail stock systems", tip: "Ask which one they use." }],
  },
  resume: { profile: p, order, headings: {}, custom: [], photo: "" },
  leftOut: { projects: [], certifications: [] },
  suggestedSkills: ["Visual merchandising"],
  ...extra,
});
const bodies = {
  email: "Dear Neha Kulkarni,\n\nI lead a team of 9 and grew sales by 45%.\n\nKind regards,\nPriya Nair",
  cover_letter: "Dear Neha Kulkarni,\n\nI run a busy restaurant floor.\n\nKind regards,\nPriya Nair",
};
const writeAnswer = (docs) => ({
  messages: docs.map((id) => ({
    id,
    subject: id.match(/email|follow|thank/) ? "Assistant Store Manager – Priya Nair" : "",
    body: bodies[id] ?? `Hello, this is the ${id} text.`,
  })),
  basic: [],
  reviewed: true,
});

const browser = await chromium.launch({ channel: "chrome" });
process.on("uncaughtException", (e) => {
  console.log(
    `STOPPED: ${e.message.slice(0, 900)}\n${e.stack?.match(/screens\.mjs:\d+/)?.[0]}\n${passed} passed, failed so far: ${failed}`,
  );
  process.exit(1);
});

async function open(width, answers = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width < 500 ? 780 : 950 },
    acceptDownloads: true,
    hasTouch: width < 500,
    reducedMotion: "reduce",
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await context.newPage();
  const noise = [];
  const calls = [];
  page.on(
    "console",
    (m) => ["error", "warning"].includes(m.type()) && !/status of (4|5)\d\d/.test(m.text()) && noise.push(m.text()),
  );
  page.on("pageerror", (e) => noise.push(e.stack ?? e.message));
  await page.route("**/api/*", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop();
    const body = route.request().postDataJSON();
    calls.push({ name, body });
    const make =
      answers[name] ??
      {
        read: () => ({ profile, engine: "ai" }),
        tailor: (b) => tailorAnswer(b.profile),
        write: (b) => writeAnswer(b.options.docs),
        rewrite: (b) => ({ message: { ...b.message, body: "A shorter message." } }),
        "job-link": () => ({ text: "Job title: Baker\nCompany: Loaf & Co" }),
        image: () => ({ text: "Hiring: Store Manager at Green Leaf" }),
      }[name];
    const out = make(body);
    await route.fulfill({
      status: out.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify(out.status ? { error: out.error } : out),
    });
  });
  await page.goto(`${base}/apply`);
  await page.getByRole("button", { name: "Create my application" }).and(page.locator(":enabled")).waitFor();
  return { page, noise, calls, context };
}
const sound = async (page, name) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${name}: no sideways scroll`, over <= 0, `${over}px`);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  check(
    `${name}: accessibility`,
    violations.length === 0,
    JSON.stringify(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target.join(" "))])),
  );
};
const saveAs = async (page, click) => {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), click()]);
  const path = `${shots}/${d.suggestedFilename()}`;
  await d.saveAs(path);
  return { name: d.suggestedFilename(), path };
};

let pdfPath = "";
let docxPath = "";

for (const width of [360, 768, 1440]) {
  const { page, noise, calls, context } = await open(width);
  await sound(page, `${width} start`);
  await page.screenshot({ path: `${shots}/start-${width}.png`, fullPage: true });

  await page.getByRole("button", { name: "Create my application" }).click();
  check(
    `${width}: empty form explains itself`,
    (await page.getByText("Add your resume, or paste its text.").isVisible()) &&
      (await page.getByText("Paste the job post, or write the job and company.").isVisible()),
  );
  check(`${width}: nothing sent from an empty form`, calls.length === 0);
  check(
    `${width}: focus goes to the first problem`,
    (await page.evaluate(() => document.activeElement?.id)) === "pasted",
  );
  await sound(page, `${width} errors`);

  await page.getByRole("radio", { name: "I don't have one" }).click();
  check(
    `${width}: errors go away once acted on`,
    (await page.getByText("Add your resume, or paste its text.").count()) === 0,
  );
  await page.getByRole("button", { name: "My skills" }).click();
  check(`${width}: prompts add a heading`, (await page.locator("#about").inputValue()) === "My skills: ");
  await sound(page, `${width} no resume`);
  await page.screenshot({ path: `${shots}/none-${width}.png`, fullPage: true });
  await page.getByLabel("Your name").fill("Priya N");
  await page.locator("#about").fill("I worked in a restaurant for two years and know stock control.");
  await page.locator("#job").fill("Assistant Store Manager at Fernleaf");

  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByRole("checkbox", { name: "Interview practice" }).click();
  await page.getByRole("radio", { name: "Confident" }).click();
  await page.getByRole("button", { name: /^Language / }).click();
  await page.getByRole("combobox").fill("tam");
  await sound(page, `${width} language list`);
  await page.keyboard.press("Enter");
  await sound(page, `${width} options`);
  await page.screenshot({ path: `${shots}/options-${width}.png` });
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Create my application" }).click();
  await page.getByRole("tab", { name: "Resume" }).waitFor();
  const sent = calls.find((c) => c.name === "tailor").body;
  check(
    `${width}: choices are sent`,
    sent.options.language === "Tamil" && sent.options.tone === "confident" && sent.options.docs.includes("interview"),
    JSON.stringify(sent.options),
  );
  check(`${width}: typed name wins`, sent.profile.name === "Priya N");
  await page.getByText("Fits on one page.").waitFor({ timeout: 30_000 });
  await sound(page, `${width} resume`);
  await page.screenshot({ path: `${shots}/resume-${width}.png`, fullPage: true });

  check(`${width}: unknown number is flagged`, await page.getByRole("button", { name: "“45%”" }).isVisible());
  await page.getByRole("button", { name: "“45%”" }).click();
  check(
    `${width}: a flag opens its document`,
    (await page.getByRole("tab", { name: "Application email" }).getAttribute("aria-selected")) === "true",
  );
  await page.getByLabel("Message").fill("Dear Neha Kulkarni,\n\nI lead a team of 9.");
  check(`${width}: fixing the text clears the flag`, (await page.getByRole("button", { name: "“45%”" }).count()) === 0);
  const gmail = new URL(await page.getByRole("link", { name: "Open in Gmail" }).getAttribute("href"));
  check(
    `${width}: Gmail link is complete`,
    gmail.searchParams.get("to") === job.contactEmail && gmail.searchParams.get("body").includes("team of 9"),
  );
  await page.getByRole("button", { name: "Copy text" }).click();
  check(
    `${width}: copy works`,
    (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "") ===
      "Dear Neha Kulkarni,\n\nI lead a team of 9.",
  );
  await page.getByRole("button", { name: "Shorter" }).click();
  await page.getByRole("button", { name: "Undo" }).waitFor();
  check(`${width}: rewrite works`, (await page.getByLabel("Message").inputValue()) === "A shorter message.");
  await page.getByRole("button", { name: "Undo" }).click();
  check(`${width}: undo works`, (await page.getByLabel("Message").inputValue()).includes("team of 9"));
  await sound(page, `${width} email`);
  await page.screenshot({ path: `${shots}/email-${width}.png`, fullPage: true });
  await page.getByRole("tab", { name: "Application email" }).press("ArrowRight");
  check(
    `${width}: arrow keys move between documents`,
    (await page.getByRole("tab", { name: "Cover letter" }).getAttribute("aria-selected")) === "true",
  );
  await page.getByRole("tab", { name: "WhatsApp" }).click();
  check(
    `${width}: WhatsApp has the number`,
    (await page.getByRole("link", { name: "Open in WhatsApp" }).getAttribute("href")).startsWith(
      "https://wa.me/919876543210?text=",
    ),
  );
  await page.getByRole("tab", { name: "First follow-up" }).click();
  check(`${width}: follow-up shows a date`, await page.getByText(/Send this on/).isVisible());
  await sound(page, `${width} follow-up`);

  await page.getByRole("tab", { name: "Resume" }).click();
  await page.getByRole("button", { name: "Visual merchandising" }).click();
  check(
    `${width}: a true skill can be added`,
    (await page.locator(".sheet").innerText()).includes("Visual merchandising"),
  );
  await page.getByRole("button", { name: "Edit text" }).click();
  await sound(page, `${width} editing`);
  await page.screenshot({ path: `${shots}/editing-${width}.png`, fullPage: true });
  const email = page.locator(".sheet").getByLabel("Email", { exact: true });
  const oldEmail = await email.inputValue();
  await email.fill("updated@example.com");
  await page.keyboard.press("Control+z");
  check(`${width}: Ctrl+Z undoes a resume field`, await email.inputValue() === oldEmail);
  await page.keyboard.press("Control+Shift+z");
  check(`${width}: Ctrl+Shift+Z redoes a resume field`, await email.inputValue() === "updated@example.com");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+y");
  check(`${width}: Ctrl+Y redoes a resume field`, await email.inputValue() === "updated@example.com");

  await page.locator(".sheet").getByLabel("Job title 1").fill("Store Manager");
  await page.locator(".sheet").getByLabel("Work experience 1, line 2").fill("");
  if (width === 1440) {
    await page.getByRole("button", { name: "Add a job" }).click();
    await page.locator(".sheet").getByLabel("Job title 3").fill("Weekend Coordinator");
    await page.getByRole("button", { name: "Custom section" }).click();
    await page.locator(".sheet").getByLabel("Custom section heading: custom").fill("Volunteer work");
    await page.locator(".sheet").getByLabel("Volunteer work, line 1").fill("Community garden coordinator");
    await page.locator(".sheet").getByLabel("Choose a profile photo").setInputFiles("public/og.png");
    await page.getByRole("button", { name: "Use this photo" }).click();
    await page.locator(".sheet img[alt='Profile photo']").waitFor({ state: "visible" });
    check(`${width}: profile photo is cropped and shown`, await page.locator(".sheet img[alt='Profile photo']").count() === 1);
  }
  await page.getByRole("button", { name: "Finish editing" }).click();
  const text = await page.locator(".sheet").innerText();
  check(
    `${width}: edits are kept`,
    text.includes("Store Manager") &&
      !text.includes("Cut food waste") &&
      (width !== 1440 || (text.includes("Weekend Coordinator") && text.includes("Community garden coordinator"))),
    text.slice(0, 300),
  );

  if (width === 1440) {
    await page.getByText("Fits on one page.").waitFor({ timeout: 30_000 });
    for (const style of ["Modern", "Plain", "Classic"]) {
      await page.getByRole("radio", { name: style }).click();
      await page.getByText("Fits on one page.").waitFor({ timeout: 30_000 });
      await page.locator(".sheet").screenshot({ path: `${shots}/style-${style}.png` });
    }
    const pdf = await saveAs(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    pdfPath = pdf.path;
    const doc = await getDocumentProxy(new Uint8Array(readFileSync(pdf.path)));
    const all = (await extractText(doc, { mergePages: true })).text;
    const { items } = await extractTextItems(doc, { pages: [1] });
    const height = (await doc.getPage(1)).view[3];
    const lowest = Math.min(...items[0].map((item) => item.y));
    const filled = (height - lowest) / height;
    check("PDF: content reaches down the page", filled >= 0.82, `${Math.round(filled * 100)}%`);
    check(
      "PDF: text can be read by screening software",
      [
        "Priya N",
        "+91 90000 00000",
        "Shift Supervisor",
        "Savitribai Phule Pune University",
        "Food Safety Supervisor",
        "Certifications".toUpperCase(),
      ].every((x) => all.includes(x)),
      all.slice(0, 600),
    );
    const links = (await extractLinks(doc)).links.flat();
    check(
      "PDF: links work",
      links.some((l) => l.includes("menu.example.com")) && links.some((l) => l.startsWith("mailto:")),
      String(links),
    );
    check("PDF: clear file name", pdf.name === "Priya_N_Assistant_Store_Manager_Resume.pdf", pdf.name);
    const word = await saveAs(page, () => page.getByRole("button", { name: "Word file" }).click());
    docxPath = word.path;
    const wordFiles = unzipSync(new Uint8Array(readFileSync(word.path)));
    const xml = new TextDecoder().decode(wordFiles["word/document.xml"]);
    check("Word: has the content", xml.includes("Copper Pot Kitchen") && xml.includes("Store Manager"));
    if (width === 1440)
      check(
        "Word: profile photo and custom section are included",
        Object.keys(wordFiles).some((x) => x.startsWith("word/media/")) &&
          xml.includes("Community garden coordinator") &&
          xml.toLowerCase().includes("volunteer work"),
        Object.keys(wordFiles).filter((x) => x.startsWith("word/media/")).join(","),
      );
    const zip = await saveAs(page, () => page.getByRole("button", { name: "Download everything" }).click());
    const names = Object.keys(unzipSync(new Uint8Array(readFileSync(zip.path))));
    check(
      "Zip: resume in two formats and every message",
      names.length === 9 && names.some((n) => n.endsWith(".pdf")) && names.some((n) => n.endsWith(".docx")),
      String(names),
    );
    await page.getByRole("tab", { name: "Cover letter" }).click();
    const letter = await saveAs(page, () => page.getByRole("button", { name: "PDF" }).click());
    check(
      "Letter: PDF",
      (
        await extractText(await getDocumentProxy(new Uint8Array(readFileSync(letter.path))), { mergePages: true })
      ).text.includes("busy restaurant floor"),
    );
    await page.getByRole("tab", { name: "First follow-up" }).click();
    const ics = await saveAs(page, () => page.getByRole("button", { name: "Add a reminder" }).click());
    check(
      "Reminder: calendar file",
      readFileSync(ics.path, "utf8").includes("SUMMARY:Follow up: Assistant Store Manager\\, Fernleaf"),
    );
  }

  await page.getByRole("button", { name: "New job" }).click();
  check(
    `${width}: details are remembered for the next job`,
    await page.getByText("From your notes. Using all").isVisible(),
  );
  await page.reload();
  await page.getByRole("button", { name: /Saved applications/ }).click();
  await sound(page, `${width} saved list`);
  await page.getByRole("button", { name: /^Assistant Store Manager/ }).click();
  check(`${width}: saved work survives a reload`, (await page.locator(".sheet").innerText()).includes("Store Manager"));
  check(`${width}: clean browser console`, noise.length === 0, noise.join(" | "));
  await context.close();
}

{
  const { page, calls, context } = await open(360);
  await page.locator('input[type="file"]').first().setInputFiles(pdfPath);
  await page.getByRole("button", { name: "Choose what to use" }).waitFor();
  const text = calls.find((c) => c.name === "read").body.text;
  check(
    "Upload: PDF is read in the browser, with hidden links",
    text.includes("Copper Pot Kitchen") && text.includes("menu.example.com"),
    text.slice(0, 200),
  );
  await page.getByRole("button", { name: "Choose what to use" }).click();
  await page.getByRole("checkbox", { name: "Menu website" }).click();
  await sound(page, "360 choose parts");
  await page.screenshot({ path: `${shots}/choose-360.png` });
  await page.getByRole("button", { name: /^Use these/ }).click();
  await page.getByRole("button", { name: "Contact details" }).click();
  await page.locator("#c-location").fill("Mumbai");
  await sound(page, "360 contact details");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByLabel("Link to the job post").fill("https://jobs.example.com/1");
  await page.getByRole("button", { name: "Get text" }).click();
  await page.waitForFunction(() => document.querySelector("#job").value.includes("Baker"));
  await page.getByRole("button", { name: "Create my application" }).click();
  await page.getByRole("tab", { name: "Resume" }).waitFor();
  const sent = calls.find((c) => c.name === "tailor").body.profile;
  check(
    "Choosing: unticked parts are never sent",
    sent.projects.length === 0 && sent.experience.length === 2 && sent.location === "Mumbai",
  );
  await page.getByRole("button", { name: "Back to my details" }).click();
  await page.getByRole("button", { name: "Delete everything saved here" }).click();
  await page.getByRole("button", { name: "Delete all" }).click();
  check(
    "Delete: browser storage is empty",
    (await page.evaluate(() => localStorage.length)) === 0 &&
      (await page.getByText("Add your resume", { exact: true }).isVisible()),
  );
  await page.locator('input[type="file"]').first().setInputFiles(docxPath);
  await page.getByRole("button", { name: "Choose what to use" }).waitFor();
  check(
    "Upload: Word file is read",
    calls
      .filter((c) => c.name === "read")
      .at(-1)
      .body.text.includes("Copper Pot Kitchen"),
  );
  writeFileSync(`${shots}/broken.pdf`, "not a pdf");
  await page.getByRole("button", { name: "Use a different resume" }).click();
  await page.locator('input[type="file"]').first().setInputFiles(`${shots}/broken.pdf`);
  check(
    "Upload: a broken file is explained",
    await page
      .getByText("That PDF couldn't be opened.")
      .waitFor()
      .then(
        () => true,
        () => false,
      ),
  );
  await page.locator('input[type="file"]').nth(1).setInputFiles("public/og.png");
  await page.waitForFunction(() => document.querySelector("#job").value.includes("Green Leaf"));
  check(
    "Picture: made small and sent as a clean JPEG",
    calls.find((c) => c.name === "image").body.image.startsWith("data:image/jpeg;base64,"),
  );
  await context.close();
}

{
  const hindi = { ...profile, language: "Hindi", name: "प्रिया नायर", summary: "रेस्तरां में टीम का नेतृत्व करती हूँ।" };
  const { page, context } = await open(1440, {
    read: () => ({ profile: hindi, engine: "ai" }),
    tailor: (b) => tailorAnswer(b.profile, { reviewed: false, language: "Hindi" }),
  });
  await page.locator("#pasted").fill("मैं एक रेस्तरां में शिफ्ट सुपरवाइज़र हूँ और नौ लोगों की टीम संभालती हूँ।");
  await page.locator("#job").fill("स्टोर मैनेजर, पुणे");
  await page.getByRole("button", { name: "Create my application" }).click();
  await page.getByRole("button", { name: "Save as PDF" }).waitFor();
  check(
    "Hindi: the unfinished check is admitted",
    await page.getByText("The second check against your details didn't finish.").isVisible(),
  );
  writeFileSync(`${shots}/hindi-print.pdf`, await page.pdf({ preferCSSPageSize: true, format: "A4" }));
  const doc = await getDocumentProxy(new Uint8Array(readFileSync(`${shots}/hindi-print.pdf`)));
  const text = (await extractText(doc, { mergePages: true })).text;
  check(
    "Hindi: print shows only the resume, on one page",
    doc.numPages === 1 && text.includes("Copper Pot Kitchen") && !/How it works|Download|Privacy/.test(text),
    `${doc.numPages} pages`,
  );
  await context.close();
}

{
  const { page, context } = await open(360, {
    tailor: () => ({ status: 429, error: "That was a lot of requests. Wait a minute and try again." }),
  });
  await page.getByRole("button", { name: "Fill in an example" }).click();
  await page.getByRole("button", { name: "Create my application" }).click();
  await page.getByText("That was a lot of requests.").waitFor();
  check(
    "Busy: the message is clear and nothing is lost",
    (await page.locator("#job").inputValue()).includes("Fernleaf"),
  );
  await sound(page, "360 busy");
  await context.close();
}

{
  const { page, noise, context } = await open(360);
  for (const path of ["/privacy", "/terms", "/nothing-here"]) {
    const res = await page.goto(base + path);
    check(`${path}: status`, res.status() === (path === "/nothing-here" ? 404 : 200), String(res.status()));
    await sound(page, `360 ${path}`);
  }
  await page.goto(`${base}/apply`);
  const links = await page.locator("a[href]").evaluateAll((all) => [...new Set(all.map((a) => a.href))]);
  for (const l of links.filter((x) => x.startsWith(base))) check(`link ${l}`, (await page.request.get(l)).ok());
  for (const f of [
    "/robots.txt",
    "/sitemap.xml",
    "/llms.txt",
    "/manifest.webmanifest",
    "/og.png",
    "/favicon.ico",
    "/apple-touch-icon.png",
    "/icon-maskable-512.png",
  ])
    check(`file ${f}`, (await page.request.get(base + f)).ok());
  const head = await page.request.get(base);
  check(
    "headers: no framework name, has a content policy",
    !head.headers()["x-powered-by"] && Boolean(head.headers()["content-security-policy"]),
  );
  JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
  check("pages: clean console", noise.length === 0, noise.join(" | "));
  await context.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
