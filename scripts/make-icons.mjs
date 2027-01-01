// Draws every icon and the share picture from one logo. Run: npm run icons
import { writeFileSync } from "node:fs";
import pngToIco from "png-to-ico";
import sharp from "sharp";

const mark = `<path d="M17 12h22l9 9v31a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2Z" fill="#fff"/><path d="M39 12v9h9" fill="#cfd9e6"/><path d="M22 29h20M22 36h20" stroke="#14213a" stroke-width="3.4" stroke-linecap="round"/><path d="M22 45.500h5" stroke="#d23b2b" stroke-width="4.600"/><path d="M29.500 45.500h5" stroke="#1f4fd1" stroke-width="4.600"/><path d="M37 45.500h5" stroke="#d23b2b" stroke-width="4.600"/>`;
const logo = (round, scale = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${round}" fill="#14213a"/><g transform="translate(${32 - 32 * scale} ${32.5 - 33 * scale}) scale(${scale})">${mark}</g></svg>`;

writeFileSync("public/favicon.svg", logo(14));
const png = (svg, size) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toBuffer();
for (const s of [48, 96, 192, 512]) writeFileSync(`public/icon-${s}.png`, await png(logo(14), s));
writeFileSync("public/apple-touch-icon.png", await png(logo(0, 0.9), 180));
writeFileSync("public/icon-maskable-512.png", await png(logo(0, 0.75), 512));
writeFileSync("public/favicon.ico", await pngToIco(await Promise.all([16, 32, 48].map((s) => png(logo(14), s)))));

const stripes = Array.from(
  { length: 27 },
  (_, i) => `<path d="M${i * 48 - 20} 26 l18 -26 h22 l-18 26z" fill="${i % 2 ? "#1f4fd1" : "#d23b2b"}"/>`,
).join("");
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f2f5fa"/>${stripes}<g transform="translate(80 92) scale(1.350)"><rect width="64" height="64" rx="14" fill="#14213a"/>${mark}</g><g font-family="Segoe UI, Arial, sans-serif" fill="#14213a"><text x="186" y="152" font-size="46" font-weight="700">ApplyKit</text><text x="78" y="310" font-size="78" font-weight="800">Every job. Every form.</text><text x="78" y="402" font-size="78" font-weight="800">Every file, right.</text><text x="80" y="486" font-size="33" fill="#4d5b75">Resumes and emails. Photos, signatures and PDFs in the exact size.</text><text x="80" y="534" font-size="33" fill="#4d5b75">Free, private, no sign-up.</text></g></svg>`;
writeFileSync("public/og.png", await sharp(Buffer.from(og)).png().toBuffer());
