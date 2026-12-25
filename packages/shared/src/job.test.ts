import { describe, expect, it } from "vitest";
import { JobOptions, isTerminal } from "./job";

describe("job schemas", () => {
  it("fills defaults", () => {
    expect(JobOptions.parse({})).toEqual({
      mode: "both",
      polish: "off",
      split_lead: false,
      split_drums: false,
      stems: 2,
      quality: "standard",
    });
  });
  it("knows terminal states", () => {
    expect(isTerminal("done")).toBe(true);
    expect(isTerminal("separating")).toBe(false);
  });
});
