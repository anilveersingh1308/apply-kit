import { describe, expect, it } from "vitest";
import { fitPages, metrics, paperSize } from "@/lib/render/fit";

describe("resume page fitting", () => {
  it("fills a short page without shrinking the type or stretching the gaps excessively", async () => {
    const fitted = await fitPages(
      ({ k, g }) => {
        const m = metrics("classic", { k, g });
        return 2 * m.pad + 420 * k + 230 * k * g + 85 * (m.line - 1.28) * 100;
      },
      "classic",
      "A4",
    );
    const m = metrics("classic", fitted.fit);
    expect(fitted.pages).toBe(1);
    expect(fitted.fit.k).toBeGreaterThanOrEqual(1);
    expect(fitted.fit.g).toBeLessThanOrEqual(1.7);
    expect(2 * m.pad + 420 * fitted.fit.k + 230 * fitted.fit.k * fitted.fit.g + 85 * (m.line - 1.28) * 100).toBeLessThan(
      paperSize.A4.height,
    );
  });

  it("uses the same fit calculation for Letter and multi-page documents", async () => {
    const fitted = await fitPages(
      ({ k, g }) => 2 * metrics("modern", { k, g }).pad + 1450 * k + 260 * k * g,
      "modern",
      "LETTER",
    );
    expect(fitted.pages).toBeGreaterThan(1);
    expect(fitted.fit.k).toBeGreaterThan(0);
    expect(fitted.fit.g).toBeGreaterThan(0);
    expect(paperSize.LETTER.height).toBe(792);
  });
});
