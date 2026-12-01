import { describe, expect, it } from "vitest";
import { JobOptions, creditCost, isTerminal } from "./job";

describe("job schemas", () => {
  it("fills defaults", () => {
    expect(JobOptions.parse({})).toEqual({
      mode: "both",
      polish: "off",
      split_lead: false,
      stems: 2,
      quality: "standard",
    });
  });
  it("prices add-ons", () => {
    expect(creditCost(JobOptions.parse({ split_lead: true, quality: "max" }))).toBe(3);
  });
  it("knows terminal states", () => {
    expect(isTerminal("done")).toBe(true);
    expect(isTerminal("separating")).toBe(false);
  });
});
