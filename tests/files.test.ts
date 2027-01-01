import { describe, expect, it } from "vitest";
import { findForm, forms, specPixels, specText } from "@/lib/forms/forms";
import { leastBytes, mostBytes, padTo, setDpi, toPixels } from "@/lib/media/bytes";
import { drag, growTo, headCrop, keepInside, planSheet, readPages } from "@/lib/media/geometry";
import { cleanInk } from "@/lib/media/ink";
import { rulesSchema } from "@/lib/schema";
import { nextSteps, search, tools } from "@/lib/tools";
import { onlyWritten } from "@/server/rules";

const size = { width: 1000, height: 800 };
const jpeg = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xda, 1, 2, 3, 0xff, 0xd9,
]);

describe("file bytes", () => {
  it("writes the density and reaches an exact smallest size without touching the picture", () => {
    const out = padTo(setDpi(jpeg, 200), leastBytes(80));
    expect([out[13], out[14], out[15], out[17]]).toEqual([1, 0, 200, 200]);
    expect(out.length).toBeGreaterThanOrEqual(80 * 1024);
    expect(out.length).toBeLessThan(80 * 1024 + 8);
    expect([...out.slice(-7)]).toEqual([...jpeg.slice(-7)]);
  });
  it("counts a KB so that both ways of counting are satisfied", () => {
    expect(mostBytes(20)).toBe(20_000);
    expect(leastBytes(10)).toBe(10_240);
    expect(toPixels(3.5, "cm", 200)).toBe(276);
  });
});

describe("crop box", () => {
  it("keeps its shape and stays inside the picture", () => {
    const start = { x: 100, y: 100, w: 350, h: 450 };
    for (const handle of ["nw", "ne", "sw", "se", "move"] as const)
      for (const [dx, dy] of [
        [900, 900],
        [-900, -900],
        [40, -700],
      ]) {
        const r = drag(start, handle, dx, dy, 35 / 45, size);
        expect(r.w / r.h).toBeCloseTo(35 / 45, 5);
        expect(Math.min(r.x, r.y)).toBeGreaterThanOrEqual(-0.001);
        expect(r.x + r.w).toBeLessThanOrEqual(1000.001);
        expect(r.y + r.h).toBeLessThanOrEqual(800.001);
      }
  });
  it("leaves room above the head and keeps the shape near an edge", () => {
    const face = { x: 400, y: 300, w: 120, h: 120 };
    const r = headCrop(face, 35 / 45, 0.7);
    expect(r.y).toBeLessThan(face.y - face.h * 0.5);
    expect(r.x + r.w / 2).toBeCloseTo(460);
    const edge = keepInside(headCrop({ x: 10, y: 20, w: 300, h: 300 }, 35 / 45), size);
    expect(edge.w / edge.h).toBeCloseTo(35 / 45, 5);
    expect(growTo({ x: 0, y: 0, w: 100, h: 10 }, 7 / 3).h).toBeCloseTo(100 / (7 / 3));
  });
});

it("plans print sheets", () => {
  expect(planSheet([152.4, 101.6], [35, 45], 1.5, 2).count).toBe(8);
  expect(planSheet([210, 297], [35, 45], 1.5, 2).count).toBeGreaterThanOrEqual(30);
  expect(planSheet([50, 50], [60, 60]).count).toBe(0);
});

it("reads page lists", () => {
  expect(readPages("1-3, 5", 6)).toEqual([0, 1, 2, 4]);
  expect(readPages("3 - , 1", 4)).toEqual([2, 3, 0]);
  expect(readPages("7", 4)).toBeNull();
  expect(readPages("3-1", 4)).toBeNull();
  expect(readPages("all", 4)).toBeNull();
});

it("finds ink in a shadow and ignores blank paper", () => {
  const make = (ink: boolean) => {
    const width = 200;
    const height = 100;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const paper = 235 - x * 0.6;
        const v = ink && x > 60 && x < 140 && y > 40 && y < 50 ? 40 : paper;
        data.set([v, v, v, 255], (y * width + x) * 4);
      }
    return { data, width, height };
  };
  const page = make(true);
  const box = cleanInk(page, "black");
  expect(box?.x).toBeGreaterThan(55);
  expect((box?.x ?? 0) + (box?.w ?? 0)).toBeLessThan(145);
  expect(page.data[(90 * 200 + 190) * 4]).toBe(255);
  expect(cleanInk(make(false), "black")).toBeNull();
});

describe("the lists", () => {
  it("every form rule is complete and possible", () => {
    for (const f of forms) {
      expect(f.source, f.id).toMatch(/^https:\/\//);
      for (const s of f.files) {
        expect(s.minKB ?? 0, `${f.id} ${s.id}`).toBeLessThan(s.maxKB ?? Infinity);
        if (s.kind === "photo" || s.kind === "signature") expect(specPixels(s), `${f.id} ${s.id}`).not.toBeNull();
        else expect(Boolean(s.maxKB || s.px), `${f.id} ${s.id}`).toBe(true);
      }
    }
    expect(new Set(forms.map((f) => f.id)).size).toBe(forms.length);
    expect(specText(findForm("ibps")!.files[1])).toBe("JPG, 140 × 60 px, 10 to 20 KB");
    expect(specText(findForm("ssc")!.files[0])).toBe("JPG, 6 × 2 cm, 10 to 20 KB");
  });
  it("suggestions never point back to the same function", () => {
    for (const t of tools) expect(nextSteps[t.id].some(([id]) => id === t.id)).toBe(false);
  });
  it("search understands everyday words", () => {
    const first = (q: string) => search(tools, q)[0]?.id;
    expect(first("photo kb kam karna")).toBe("image-size-kb");
    expect(first("heic to jpg")).toBe("convert");
    expect(first("self attested")).toBe("sign-pdf");
    expect(search(tools, "zzzz")).toEqual([]);
  });
});

it("drops limits that are not written in the pasted rules", () => {
  const { files } = rulesSchema.parse({
    files: [
      { name: "Photo", kind: "photo", width: 3.5, height: 4.5, unit: "cm", minKB: 20, maxKB: 50 },
      { name: "Marksheet", kind: "pdf", maxKB: 2000, minKB: 77 },
      { name: "Stamp", kind: "image", width: 35, height: 45, unit: "mm" },
      { name: "Guess", kind: "image", width: 640, height: 480, maxKB: 99 },
    ],
  });
  const kept = onlyWritten(files, "Photo 3.5 x 4.5 cm, २० KB to ५० KB. Marksheet PDF up to 2 MB.");
  expect(kept.map((f) => [f.name, f.width, f.minKB, f.maxKB])).toEqual([
    ["Photo", 3.5, 20, 50],
    ["Marksheet", 0, 0, 2000],
    ["Stamp", 35, 0, 0],
  ]);
});
