import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("allows relative paths", () => expect(safeNext("/library?x=1")).toBe("/library?x=1"));
  it.each(["//evil.com", "https://evil.com", "/\\evil.com", null, ""])("rejects %s", (v) =>
    expect(safeNext(v)).toBe("/app"),
  );
});
