// Uses every file function in a real browser and checks the finished files byte by byte.
// Needs `npm run build` and `npm start`. The portrait is a sample picture that is fetched once into .local/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import sharp from "sharp";
import { extractText, getDocumentProxy } from "unpdf";

const base = process.env.BASE ?? "http://localhost:3500";
const only = process.argv[2];
const dir = ".local/tools";
mkdirSync(dir, { recursive: true });
let passed = 0;
const failed = [];
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else {
    failed.push(name);
    console.log(`FAIL ${name} ${detail}`);
  }
};
process.on("uncaughtException", (e) => {
  console.log(
    `STOPPED: ${e.message.slice(0, 900)}\n${e.stack?.match(/tools\.mjs:\d+/g)?.slice(0, 2)}\n${passed} passed, failed: ${failed}`,
  );
  process.exit(1);
});

const at = (n) => `${dir}/${n}`;
if (!existsSync(at("face.jpg"))) {
  const res = await fetch("https://storage.googleapis.com/mediapipe-assets/portrait.jpg");
  writeFileSync(at("face.jpg"), Buffer.from(await res.arrayBuffer()));
}
// Ink on yellowish paper with a strong shadow, as from a phone.
const sign = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f3ecd6"/><stop offset="1" stop-color="#8f8871"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/><path d="M420 640c60-190 130-240 150-120s-70 210-30 190 100-190 140-170-20 130 30 120 60-150 110-130-10 120 40 110 70-120 110-90 20 90 80 60 90-110 150-120" fill="none" stroke="#23263a" stroke-width="13" stroke-linecap="round"/></svg>`;
await sharp(Buffer.from(sign)).jpeg({ quality: 88 }).toFile(at("sign.jpg"));
const card = (side) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="630"><rect width="1000" height="630" fill="#fdf7ec" stroke="#999"/><text x="60" y="120" font-size="52" font-family="Arial">SPECIMEN CARD ${side}</text><text x="60" y="520" font-size="66" font-family="Arial">0000 1111 2222</text></svg>`;
await sharp(Buffer.from(card("FRONT")))
  .jpeg()
  .toFile(at("front.jpg"));
await sharp(Buffer.from(card("BACK")))
  .jpeg()
  .toFile(at("back.jpg"));
const text = await PDFDocument.create();
const font = await text.embedFont(StandardFonts.Helvetica);
for (let i = 1; i <= 4; i++)
  text.addPage([595, 842]).drawText(`Certificate page ${i}`, { x: 60, y: 760, size: 24, font });
writeFileSync(at("pages.pdf"), await text.save());
const heavy = await PDFDocument.create();
const heavyFont = await heavy.embedFont(StandardFonts.Helvetica);
for (let i = 0; i < 2; i++) {
  // Soft noise behaves like a camera photo of paper.
  const scan = await sharp({
    create: {
      width: 2000,
      height: 2700,
      channels: 3,
      background: "#e9e4d8",
      noise: { type: "gaussian", mean: 205, sigma: 16 },
    },
  })
    .jpeg({ quality: 92 })
    .toBuffer();
  const page = heavy.addPage([595, 842]);
  page.drawImage(await heavy.embedJpg(scan), { x: 40, y: 60, width: 515, height: 660 });
  page.drawText(`Marksheet ${i + 1} selectable`, { x: 60, y: 780, size: 18, font: heavyFont });
}
writeFileSync(at("heavy.pdf"), await heavy.save());

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1360, height: 900 },
  acceptDownloads: true,
  reducedMotion: "reduce",
});
const page = await context.newPage();
page.setDefaultTimeout(45_000);
let noise = [];
page.on("console", (m) => ["error", "warning"].includes(m.type()) && noise.push(m.text().slice(0, 200)));
page.on("pageerror", (e) => noise.push(`page error: ${e.message}`));
const outside = [];
page.on("request", (r) => {
  const u = r.url();
  if (!u.startsWith(base) && !/^(blob|data):/.test(u)) outside.push(u);
  if (r.method() === "POST") outside.push(`POST ${u}`);
});

const open = async (path, files) => {
  await page.goto(base + path);
  await page.waitForLoadState("networkidle");
  if (files) await page.locator('input[type="file"]').first().setInputFiles(files.map(at));
};
const save = async (button) => {
  const [d] = await Promise.all([page.waitForEvent("download"), button.click()]);
  await d.saveAs(at(d.suggestedFilename()));
  const bytes = readFileSync(at(d.suggestedFilename()));
  return { name: d.suggestedFilename(), bytes };
};
const words = async (bytes) =>
  (await extractText(await getDocumentProxy(new Uint8Array(bytes)), { mergePages: true })).text;
const inKB = (b, min, max) => b.length <= max * 1000 && b.length >= min * 1024;
const sound = async (name) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${name}: no sideways scroll`, over <= 0, `${over}px`);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  check(
    `${name}: accessibility`,
    !violations.length,
    JSON.stringify(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target.join(" "))])),
  );
};
const shot = (name) => page.screenshot({ path: at(`shot-${name}.png`), fullPage: true });

const parts = {
  async adviser() {
    await open("/");
    await shot("home");
    await sound("home");
    await page.locator('input[type="file"]').first().setInputFiles(at("face.jpg"));
    await page.getByText("one face found").waitFor();
    check(
      "adviser: a face leads to the photo maker",
      (await page.locator("[role=status] li").first().innerText()).includes("Passport and form photo"),
    );
    await shot("adviser");
    await page.locator('input[type="file"]').first().setInputFiles(at("sign.jpg"));
    await page.getByText("looks like writing on paper").waitFor();
    await page.locator('input[type="file"]').first().setInputFiles(at("heavy.pdf"));
    await page.getByText("Many forms allow only").waitFor();
    await page.getByRole("button", { name: /Make a PDF smaller/ }).click();
    await page.getByRole("button", { name: "Make the PDF" }).and(page.locator(":enabled")).waitFor();
    check("adviser: the file goes along to the next page", page.url().endsWith("/tools/compress-pdf"));
  },
  async photo() {
    await open("/tools/passport-photo", ["face.jpg"]);
    await page.getByRole("button", { name: "Download JPG" }).waitFor();
    await page.waitForTimeout(1500);
    await shot("photo");
    await sound("photo");
    let f = await save(page.getByRole("button", { name: "Download JPG" }));
    let m = await sharp(f.bytes).metadata();
    check(
      "photo: 3.5 × 4.5 cm at 300 DPI",
      m.width === 413 && m.height === 531 && m.density === 300,
      JSON.stringify([m.width, m.height, m.density]),
    );
    await page.getByLabel("From KB").fill("20");
    await page.getByLabel("To KB").fill("50");
    await page.getByRole("radio", { name: "White" }).click();
    f = await save(page.getByRole("button", { name: "Download JPG" }));
    check("photo: inside 20 to 50 KB", inKB(f.bytes, 20, 50), String(f.bytes.length));
    const corner = await sharp(
      await sharp(f.bytes).extract({ left: 4, top: 4, width: 20, height: 20 }).png().toBuffer(),
    ).stats();
    check(
      "photo: the background is white",
      corner.channels.every((c) => c.mean > 250),
      JSON.stringify(corner.channels.map((c) => c.mean)),
    );
    await shot("photo-white");
    await page.locator("summary", { hasText: "Name and date on the photo" }).click();
    await page.getByLabel("Name", { exact: true }).fill("PRIYA NAIR");
    await page.getByLabel("Date of photo").fill("31-12-2026");
    f = await save(page.getByRole("button", { name: "Download JPG" }));
    writeFileSync(at("named.jpg"), f.bytes);
    const strip = await sharp(
      await sharp(f.bytes).extract({ left: 0, top: 440, width: 413, height: 91 }).greyscale().png().toBuffer(),
    ).stats();
    check(
      "photo: name and date are printed below",
      strip.channels[0].min < 60 && strip.channels[0].mean > 190 && inKB(f.bytes, 20, 50),
      JSON.stringify(strip.channels[0].mean),
    );
    await page.getByRole("button", { name: /Print photos on a sheet/ }).click();
    await page.getByText(/photos on 4 × 6 inch/).waitFor();
    check(
      "next step: the finished photo is already there",
      (await page.getByText(/8 photos on 4 × 6 inch/).count()) === 1,
    );
    await shot("sheet");
    await sound("sheet");
    const jpg = await save(page.getByRole("button", { name: "JPG", exact: true }));
    m = await sharp(jpg.bytes).metadata();
    check(
      "sheet: 4 × 6 inch at 300 DPI",
      m.width === 1800 && m.height === 1200 && m.density === 300,
      `${m.width}x${m.height}`,
    );
  },
  async signature() {
    await open("/tools/signature", ["sign.jpg"]);
    await page.getByText("inside the limits").waitFor();
    await page.waitForTimeout(800);
    await shot("signature");
    await sound("signature");
    const f = await save(page.getByRole("button", { name: "Download JPG" }));
    const m = await sharp(f.bytes).metadata();
    check(
      "signature: 140 × 60 px, 10 to 20 KB",
      m.width === 140 && m.height === 60 && inKB(f.bytes, 10, 20),
      `${m.width}x${m.height} ${f.bytes.length}`,
    );
    const s = await sharp(f.bytes).greyscale().stats();
    check(
      "signature: white paper, dark ink",
      s.channels[0].max > 250 && s.channels[0].min < 60 && s.channels[0].mean > 200,
      JSON.stringify(s.channels[0]),
    );
    await page.getByRole("radio", { name: "Blue" }).click();
    await page.getByLabel(/See-through background/).check();
    await page.getByLabel("To KB").fill("");
    await page.getByLabel("From KB").fill("");
    await page.getByRole("button", { name: "Download PNG" }).waitFor();
    await page.waitForTimeout(900);
    const png = await save(page.getByRole("button", { name: "Download PNG" }));
    const p = await sharp(png.bytes).ensureAlpha().raw().toBuffer();
    check("signature: PNG is see-through", p[3] < 12, String(p[3]));
    await open("/tools/signature");
    const pad = await page.getByRole("img", { name: /Signature pad/ }).boundingBox();
    await page.mouse.move(pad.x + 80, pad.y + 100);
    await page.mouse.down();
    for (let i = 1; i < 30; i++) await page.mouse.move(pad.x + 80 + i * 12, pad.y + 100 + Math.sin(i / 2) * 40);
    await page.mouse.up();
    await page.getByRole("button", { name: "Use this signature" }).click();
    await page.getByText("inside the limits").waitFor();
    check("signature: drawing works", true);
  },
  async image() {
    await open("/tools/resize-image", ["face.jpg"]);
    await page.getByLabel("Width").fill("640");
    await page.getByLabel("Height").fill("480");
    await page.getByLabel("To KB").fill("60");
    await page.getByText("640 × 480 px").waitFor();
    const f = await save(page.getByRole("button", { name: "Download JPG" }));
    const m = await sharp(f.bytes).metadata();
    check(
      "resize: exact pixels under the limit",
      m.width === 640 && m.height === 480 && f.bytes.length <= 60_000,
      `${m.width}x${m.height} ${f.bytes.length}`,
    );
    await sound("resize");
    await open("/tools/crop-image", ["face.jpg"]);
    await page.getByRole("button", { name: "16 : 9" }).click();
    await page.getByRole("radio", { name: "WebP" }).click();
    await page.getByRole("button", { name: "Download WEBP" }).waitFor();
    await page.waitForTimeout(700);
    const w = await sharp((await save(page.getByRole("button", { name: "Download WEBP" }))).bytes).metadata();
    check(
      "crop: ratio and format",
      w.format === "webp" && Math.abs(w.width / w.height - 16 / 9) < 0.02,
      `${w.format} ${w.width}x${w.height}`,
    );
    await page.getByRole("group", { name: /Crop box/ }).press("ArrowRight");
    await open("/tools/image-size-kb", ["face.jpg", "front.jpg"]);
    await page.getByLabel("From KB").fill("80");
    await page.getByLabel("To KB").fill("100");
    await page.getByRole("button", { name: "Change 2 pictures" }).click();
    await page.getByRole("button", { name: "Download all 2 as a zip" }).waitFor();
    await sound("kb");
    const zip = unzipSync(
      new Uint8Array((await save(page.getByRole("button", { name: "Download all 2 as a zip" }))).bytes),
    );
    const sizes = Object.values(zip).map((b) => b.length);
    check(
      "KB: every file is between 80 and 100 KB",
      sizes.length === 2 && Object.values(zip).every((b) => inKB(b, 80, 100)),
      String(sizes),
    );
    for (const b of Object.values(zip)) await sharp(b).stats();
    await open("/tools/join-images", ["front.jpg", "back.jpg"]);
    await page.getByRole("radio", { name: "One below the other" }).click();
    await page.waitForTimeout(700);
    await shot("join");
    await sound("join");
    const j = await sharp((await save(page.getByRole("button", { name: "JPG", exact: true }))).bytes).metadata();
    check("join: both sides, one below the other", j.height > j.width, `${j.width}x${j.height}`);
  },
  async pdf() {
    await open("/tools/compress-pdf", ["heavy.pdf"]);
    const before = readFileSync(at("heavy.pdf")).length;
    await page.getByRole("button", { name: "500 KB" }).click();
    await page.getByRole("button", { name: "Make the PDF" }).and(page.locator(":enabled")).click();
    await page.getByRole("button", { name: "Download PDF" }).waitFor({ timeout: 90_000 });
    let f = await save(page.getByRole("button", { name: "Download PDF" }));
    check(
      `compress: ${Math.round(before / 1000)} KB to under 500 KB`,
      f.bytes.length <= 500_000,
      String(f.bytes.length),
    );
    check("compress: the text can still be selected", (await words(f.bytes)).includes("Marksheet 1 selectable"));
    await shot("compress");
    await sound("compress");
    await page.getByRole("button", { name: "100 KB" }).click();
    await page.getByRole("button", { name: "Make the PDF" }).click();
    await page.getByRole("button", { name: "Download PDF" }).waitFor({ timeout: 90_000 });
    f = await save(page.getByRole("button", { name: "Download PDF" }));
    check(
      "compress: to under 100 KB, and it says how",
      f.bytes.length <= 100_000 && (await page.getByText(/redrawn as pictures/).count()) === 1,
      String(f.bytes.length),
    );

    await open("/tools/merge-pdf", ["pages.pdf", "front.jpg"]);
    await page.getByAltText("Page 5").waitFor();
    await page.getByRole("button", { name: "Move page 5 earlier" }).click();
    await page.getByRole("button", { name: "Remove page 1" }).click();
    await page.getByRole("button", { name: "Turn page 1" }).click();
    await page.getByLabel("Add page numbers").check();
    await shot("merge");
    await sound("merge");
    await page.getByRole("button", { name: "Make the PDF" }).click();
    f = await save(page.getByRole("button", { name: "Download PDF" }));
    const doc = await PDFDocument.load(f.bytes);
    const t = await words(f.bytes);
    check(
      "merge: order, turn, delete and numbers",
      doc.getPageCount() === 4 &&
        doc.getPage(0).getRotation().angle === 90 &&
        !t.includes("page 1 ") &&
        t.includes("Page 4 of 4") &&
        t.indexOf("page 2") < t.indexOf("page 4"),
      t.replace(/\s+/g, " "),
    );

    await open("/tools/organise-pdf", ["pages.pdf"]);
    await page.getByAltText("Page 4").waitFor();
    await page.getByLabel(/Pages to keep/).fill("2-3");
    await page.getByRole("button", { name: "Make the PDF" }).click();
    f = await save(page.getByRole("button", { name: "Download PDF" }));
    check(
      "split: keeps pages 2 and 3",
      (await PDFDocument.load(f.bytes)).getPageCount() === 2 && (await words(f.bytes)).includes("page 3"),
    );
    const zip = await save(page.getByRole("button", { name: /Save each page/ }));
    check("split: one PDF for each page", Object.keys(unzipSync(new Uint8Array(zip.bytes))).length === 2);
    await page.getByLabel(/Pages to keep/).fill("9");
    await page.getByRole("button", { name: "Make the PDF" }).click();
    await page.getByText("Write pages like 1-3, 5. This file has 4.").waitFor();

    await open("/tools/pdf-password", ["pages.pdf"]);
    await page.getByLabel("Password", { exact: true }).fill("Test1234");
    await sound("password");
    await page.getByRole("button", { name: "Lock the PDF" }).click();
    f = await save(page.getByRole("button", { name: /Download the locked/ }));
    writeFileSync(at("locked.pdf"), f.bytes);
    check(
      "password: a locked file needs it",
      await PDFDocument.load(f.bytes).then(
        () => false,
        () => true,
      ),
    );
    await open("/tools/compress-pdf", ["locked.pdf"]);
    await page.getByText("This PDF has a password.").waitFor();
    await open("/");
    await page.locator('input[type="file"]').first().setInputFiles(at("locked.pdf"));
    await page.getByRole("button", { name: /remove a PDF password/ }).click();
    await page.getByLabel("Password", { exact: true }).fill("wrong");
    await page.getByRole("button", { name: "Remove the password" }).click();
    await page.getByText("That password didn't open it.").waitFor();
    await page.getByLabel("Password", { exact: true }).fill("Test1234");
    await page.getByRole("button", { name: "Remove the password" }).click();
    f = await save(page.getByRole("button", { name: /Download the open/ }));
    check("password: the open copy opens and keeps its text", (await words(f.bytes)).includes("Certificate page 4"));
  },
  async mark() {
    await open("/tools/sign-pdf", ["pages.pdf"]);
    await page.getByRole("button", { name: "Add my signature" }).click();
    await page.locator("dialog input[type=file]").setInputFiles(at("sign.jpg"));
    await page.getByRole("group", { name: /^Signature/ }).waitFor();
    await page.getByRole("button", { name: "Self attested" }).click();
    await page.getByRole("button", { name: "Today's date" }).click();
    await page.getByLabel("Put these on every page").check();
    await shot("attest");
    await sound("attest");
    await page.getByRole("button", { name: "Make the copy" }).click();
    let f = await save(page.getByRole("button", { name: "Download PDF" }));
    const doc = await PDFDocument.load(f.bytes);
    check(
      "attest: every page is signed and its text stays",
      doc.getPageCount() === 4 &&
        (await words(f.bytes)).includes("Certificate page 3") &&
        f.bytes.length > readFileSync(at("pages.pdf")).length + 4000,
    );

    await open("/tools/hide-details", ["front.jpg"]);
    const area = await page.getByRole("img", { name: /with your changes/ }).boundingBox();
    const from = [area.x + area.width * 0.05, area.y + area.height * 0.72];
    await page.mouse.click(...from);
    check("hide: a tap alone adds nothing", (await page.getByRole("group", { name: /^Black box/ }).count()) === 0);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(area.x + area.width * 0.4, area.y + area.height * 0.86, { steps: 6 });
    await page.mouse.up();
    await page.getByRole("group", { name: /^Black box/ }).waitFor();
    await shot("hide");
    await sound("hide");
    await page.getByRole("button", { name: "Make the copy" }).click();
    f = await save(page.getByRole("button", { name: "Download JPG" }));
    const dark = await sharp(
      await sharp(f.bytes).extract({ left: 120, top: 480, width: 120, height: 30 }).png().toBuffer(),
    ).stats();
    check(
      "hide: the number is gone from the picture",
      dark.channels.every((c) => c.max < 30),
      JSON.stringify(dark.channels.map((c) => c.max)),
    );
    await open("/tools/hide-details", ["pages.pdf"]);
    await page.getByRole("button", { name: "Add a black box" }).click();
    await page.getByRole("button", { name: "Make the copy" }).click();
    f = await save(page.getByRole("button", { name: "Download PDF" }));
    check("hide: no text is left under a PDF's boxes", !(await words(f.bytes)).includes("Certificate"));
  },
  async convert() {
    await open("/tools/convert", ["pages.pdf"]);
    await page.getByRole("button", { name: "Convert" }).click();
    await page.getByRole("button", { name: "Download all 4 as a zip" }).waitFor();
    check(
      "convert: PDF to 4 JPGs",
      Object.keys(unzipSync(new Uint8Array((await save(page.getByRole("button", { name: /as a zip/ }))).bytes)))
        .length === 4,
    );
    await page.getByRole("radio", { name: "Word" }).click();
    await page.getByRole("button", { name: "Convert" }).click();
    const word = await save(page.getByRole("button", { name: "Download pages.docx" }));
    check(
      "convert: PDF to Word",
      new TextDecoder()
        .decode(unzipSync(new Uint8Array(word.bytes))["word/document.xml"])
        .includes("Certificate page 2"),
    );
    await sound("convert");
    await open("/tools/convert", ["pages.docx"]);
    await page.locator(".word-pages section, .word-pages article").first().waitFor();
    await page.getByRole("button", { name: "Save as PDF" }).and(page.locator(":enabled")).waitFor();
    await sound("word");
    writeFileSync(at("word-print.pdf"), await page.pdf({ preferCSSPageSize: true }));
    const t = await words(readFileSync(at("word-print.pdf")));
    check(
      "convert: Word to PDF prints only the pages",
      t.includes("Certificate page 1") && !/How to do it|Goes well with|Add more files/.test(t),
      t.slice(0, 300),
    );
    await open("/tools/convert", ["face.jpg"]);
    await page.getByRole("radio", { name: "PNG" }).click();
    await page.getByRole("button", { name: "Convert" }).click();
    check(
      "convert: JPG to PNG",
      (await sharp((await save(page.getByRole("button", { name: "Download face.png" }))).bytes).metadata()).format ===
        "png",
    );
  },
  async kit() {
    await open("/forms/ibps");
    await sound("kit empty");
    const add = async (n, files) =>
      page.locator("ol > li").nth(n).locator('input[type="file"]').setInputFiles(files.map(at));
    await add(0, ["face.jpg"]);
    await add(1, ["sign.jpg"]);
    await add(2, ["sign.jpg"]);
    await add(3, ["sign.jpg"]);
    await add(4, ["heavy.pdf"]);
    await page.getByText("5 of 5 ready.").waitFor({ timeout: 120_000 });
    await shot("kit");
    await sound("kit full");
    await page.getByLabel(/Keep my photo and signature/).check();
    await page.getByText("will be kept on this device only").waitFor();
    const zip = unzipSync(
      new Uint8Array((await save(page.getByRole("button", { name: "Download all 5 files" }))).bytes),
    );
    const want = {
      "photo.jpg": [200, 230, 20, 50],
      "signature.jpg": [140, 60, 10, 20],
      "thumb.jpg": [240, 240, 20, 50],
      "declaration.jpg": [800, 400, 50, 100],
    };
    for (const [name, [w, h, min, max]] of Object.entries(want)) {
      const m = await sharp(zip[name]).metadata();
      check(
        `kit: ${name} is ${w} × ${h}, ${min} to ${max} KB`,
        m.width === w && m.height === h && inKB(zip[name], min, max),
        `${m.width}x${m.height} ${zip[name].length}`,
      );
    }
    check(
      "kit: certificate.pdf is under 500 KB",
      zip["certificate.pdf"].length <= 500_000,
      String(zip["certificate.pdf"].length),
    );
    await page.getByRole("button", { name: "Adjust" }).first().click();
    await page.locator("dialog").getByRole("button", { name: "Use this" }).waitFor();
    await page.waitForTimeout(900);
    await shot("kit-adjust");
    await sound("kit adjust");
    await page.locator("dialog").getByRole("button", { name: "Use this" }).click();
    // The next form is filled from the saved originals with one click.
    await open("/forms/ctet");
    await page.getByRole("button", { name: /Fill in my saved photo and signature/ }).click();
    await page.getByText("2 of 2 ready.").waitFor({ timeout: 60_000 });
    const ctet = unzipSync(
      new Uint8Array((await save(page.getByRole("button", { name: "Download all 2 files" }))).bytes),
    );
    check("kit: the next form fills itself", inKB(ctet["photo.jpg"], 10, 100) && inKB(ctet["signature.jpg"], 3, 30));
    await page.getByRole("button", { name: "Delete my saved photo and signature" }).click();
    await page.reload();
    await page.waitForLoadState("networkidle");
    check(
      "kit: saved files can be deleted",
      (await page.getByRole("button", { name: /Fill in my saved/ }).count()) === 0,
    );
    await open("/forms/neet");
    check(
      "kit: forms that forbid editing say so",
      await page.getByText(/background and name tools are off/).isVisible(),
    );
    await open("/forms/railway");
    check(
      "kit: unconfirmed sizes are labelled",
      await page.getByText(/couldn't read these sizes in the official notice/).isVisible(),
    );
    await open("/forms/other");
    await page.getByRole("button", { name: "Type the sizes myself" }).click();
    await page.getByRole("button", { name: "Type the sizes myself" }).click();
    await sound("other form");
    await page.getByRole("button", { name: "Add my files" }).click();
    check("other form: becomes a kit", (await page.locator("ol > li").count()) === 2);
  },
  async finder() {
    await open("/tools");
    await sound("all tools");
    for (const [query, want] of [
      ["signature 10 kb", "Signature"],
      ["pdf chota karna", "Make a PDF smaller"],
      ["aadhaar password", "Add or remove a PDF password"],
      ["ssc photo", "SSC exams"],
      ["ocr", "Picture to text"],
      ["fresher resume", "Resume without experience"],
    ]) {
      await page.keyboard.press("Control+k");
      await page.getByRole("combobox").fill(query);
      const first = await page.getByRole("option").first().innerText();
      check(`finder: “${query}”`, first.startsWith(want), first);
      if (query === "ocr") {
        await sound("finder");
        await page.keyboard.press("Enter");
        await page.waitForURL("**/tools/picture-to-text");
      } else await page.getByRole("button", { name: "Close" }).click();
    }
    for (const p of ["/tools", "/forms", "/apply"]) {
      await open(p);
      const links = await page.locator("main a[href]").evaluateAll((all) => [...new Set(all.map((a) => a.href))]);
      for (const l of links.filter((x) => x.startsWith(base))) check(`link ${l}`, (await page.request.get(l)).ok());
    }
    const map = await (await page.request.get(`${base}/sitemap.xml`)).text();
    check("sitemap lists every page", (map.match(/<loc>/g) ?? []).length > 45);
    check("unknown function is a 404", (await page.request.get(`${base}/tools/nothing`)).status() === 404);
  },
  async phone() {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const [name, path, files] of [
      ["home", "/", null],
      ["forms", "/forms", null],
      ["photo", "/tools/passport-photo", ["face.jpg"]],
      ["signature", "/tools/signature", ["sign.jpg"]],
      ["merge", "/tools/merge-pdf", ["pages.pdf"]],
      ["attest", "/tools/sign-pdf", ["pages.pdf"]],
      ["kit", "/forms/ibps", ["face.jpg"]],
      ["other", "/forms/other", null],
      ["apply", "/apply", null],
    ]) {
      await open(path, files);
      await page.waitForTimeout(files ? 3500 : 300);
      await sound(`360 ${name}`);
      await shot(`360-${name}`);
    }
    await page.setViewportSize({ width: 768, height: 1000 });
    for (const [name, path] of [
      ["home", "/"],
      ["kit", "/forms/ibps"],
      ["tools", "/tools"],
    ]) {
      await open(path);
      await sound(`768 ${name}`);
    }
    await page.setViewportSize({ width: 1360, height: 900 });
  },
};
for (const [name, run] of Object.entries(parts)) {
  if (only && !only.split(",").includes(name)) continue;
  noise = [];
  const start = Date.now();
  await run();
  // The face helper writes start-up notes to the console as "errors". They are not faults.
  const real = noise.filter(
    (n) =>
      !/INFO:|TensorFlow Lite|gl_context|OpenGL|inference_feedback|landmark_projection|status of 404|W0000|I0000/.test(
        n,
      ),
  );
  check(`${name}: clean console`, !real.length, real.slice(0, 4).join(" | "));
  console.log(`${name} ${((Date.now() - start) / 1000).toFixed(0)} s`);
}
check("privacy: no file left the device", !outside.length, outside.slice(0, 5).join(" "));
await browser.close();
console.log(`\n${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
