import { describe, expect, it } from "vitest";
import { constantTimeEqual, isAuthorized } from "./site-auth";

const basic = (user: string, pass: string) => "Basic " + btoa(`${user}:${pass}`);

describe("site password gate", () => {
  it("accepts the right password with any username", () => {
    expect(isAuthorized(basic("", "hunter2"), "hunter2")).toBe(true);
    expect(isAuthorized(basic("me", "hunter2"), "hunter2")).toBe(true);
  });
  it("rejects wrong, missing and malformed credentials", () => {
    expect(isAuthorized(basic("me", "nope"), "hunter2")).toBe(false);
    expect(isAuthorized(basic("me", "hunter2 "), "hunter2")).toBe(false);
    expect(isAuthorized(null, "hunter2")).toBe(false);
    expect(isAuthorized("Bearer abc", "hunter2")).toBe(false);
    expect(isAuthorized("Basic !!!not-base64", "hunter2")).toBe(false);
  });
  it("passwords containing colons still work", () => {
    expect(isAuthorized(basic("me", "a:b:c"), "a:b:c")).toBe(true);
  });
  it("compares without short-circuiting", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
    expect(constantTimeEqual("", "")).toBe(true);
  });
});
