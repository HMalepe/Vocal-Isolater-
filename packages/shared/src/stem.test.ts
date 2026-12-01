import { describe, expect, it } from "vitest";
import { STEM_COLORS, STEM_KINDS } from "./stem";

describe("stems", () => {
  it("has a colour for every kind", () => {
    for (const k of STEM_KINDS) expect(STEM_COLORS[k]).toMatch(/^#[0-9A-F]{6}$/i);
  });
});
