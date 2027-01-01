// One real run in the browser with the invented example person. Uses the AI allowance: about 5 requests.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const base = process.env.BASE ?? "http://localhost:3500";
mkdirSync(".local/shots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const problems = [];
page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
page.on("requestfailed", (r) => problems.push(`failed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${base}/apply`);
await page.screenshot({ path: ".local/shots/home-1440.png" });
await page.getByRole("button", { name: "Fill in an example" }).click();
const start = Date.now();
await page.getByRole("button", { name: "Create my application" }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: ".local/shots/progress-1440.png" });
await page.getByRole("tab", { name: "Resume" }).waitFor({ timeout: 120_000 });
console.log(`finished after ${((Date.now() - start) / 1000).toFixed(1)} s`);
await page
  .getByText("Fits on one page.")
  .waitFor({ timeout: 30_000 })
  .catch(() => console.log("no one-page note"));
await page.screenshot({ path: ".local/shots/result-1440.png", fullPage: true });
const [pdf] = await Promise.all([
  page.waitForEvent("download"),
  page.getByRole("button", { name: "Download PDF" }).click(),
]);
await pdf.saveAs(`.local/shots/${pdf.suggestedFilename()}`);
console.log("pdf", pdf.suggestedFilename());
const [zip] = await Promise.all([
  page.waitForEvent("download"),
  page.getByRole("button", { name: "Download everything" }).click(),
]);
await zip.saveAs(`.local/shots/${zip.suggestedFilename()}`);
console.log("zip", zip.suggestedFilename());
for (const tab of await page.getByRole("tab").allTextContents()) {
  await page.getByRole("tab", { name: tab, exact: true }).click();
  if (tab === "Resume") continue;
  const subject = page.getByLabel("Subject", { exact: true });
  console.log(
    `\n#### ${tab}\n${(await subject.count()) ? `Subject: ${await subject.inputValue()}\n` : ""}${await page.locator("textarea").first().inputValue()}`,
  );
}
await page.getByRole("tab", { name: "Application email" }).click();
await page.screenshot({ path: ".local/shots/email-1440.png", fullPage: true });
console.log("\nside:", (await page.locator("aside").innerText()).slice(0, 2500));
console.log("\nproblems:", problems);
await browser.close();
