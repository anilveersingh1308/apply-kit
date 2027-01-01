export type Look = { style: "classic" | "modern" | "plain"; paper: "A4" | "LETTER" };

export const styles: { id: Look["style"]; name: string }[] = [
  { id: "classic", name: "Classic" },
  { id: "modern", name: "Modern" },
  { id: "plain", name: "Plain" },
];

/** Shared by the preview, the PDF and the Word file so all three match. Sizes are in points. */
export const looks = {
  classic: { accent: "#1f3f6b", name: 22, heading: 11.5, body: 10.4, rule: true, upper: true, center: false },
  modern: { accent: "#0b6b62", name: 25, heading: 12.5, body: 10.4, rule: false, upper: false, center: false },
  plain: { accent: "#111111", name: 20, heading: 11, body: 10.2, rule: true, upper: true, center: true },
} as const;

/** Letters the embedded font can draw: Latin, Greek, Cyrillic, Vietnamese and common signs. */
const drawable =
  /^[\s\u0020-\u024F\u0259\u02C6-\u02DD\u0300-\u0304\u0306-\u030C\u0323\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF\u2010\u2013-\u2014\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u20B9\u2122\u2192]*$/u;

/** Harmless look-alikes the writer sometimes uses. */
export const plainSigns = (s: string) =>
  s
    .replace(/[\u2011\u2012]/g, "-")
    .replace(/[\u2002-\u200A\u202F]/g, " ")
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, "")
    .replace(/\u2212/g, "-");

export const canDraw = (s: string) => drawable.test(plainSigns(s).normalize("NFC"));

export const isRightToLeft = (s: string) => {
  const rtl = s.match(/[\u0590-\u08FF\uFB1D-\uFEFC]/g)?.length ?? 0;
  return rtl > (s.match(/\p{L}/gu)?.length ?? 0) * 0.4;
};

export const fileName = (...parts: string[]) =>
  parts
    .map((p) =>
      p
        .replace(/\([^)]*\)/g, "")
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, "_")
        .replace(/^_+|_+$/g, ""),
    )
    .filter(Boolean)
    .join("_")
    .slice(0, 90) || "Resume";
