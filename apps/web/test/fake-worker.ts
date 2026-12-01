import { createHmac } from "node:crypto";
import { vi } from "vitest";

export const SECRET = "0123456789abcdef-secret";
export const BASE = "https://acme--stemcraft-web.modal.run";
export const JOB = "a".repeat(32);

export type Call = {
  method: string;
  path: string;
  search: string;
  headers: Headers;
  body: unknown;
};

/** Installs a global fetch that behaves like the worker: verifies signatures, records calls. */
export function installFakeWorker(handler: (call: Call) => Response | Promise<Response>): {
  calls: Call[];
  restore: () => void;
} {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    const method = (init?.method ?? "GET").toUpperCase();
    const expected = createHmac("sha256", SECRET)
      .update(`${headers.get("x-timestamp")}\n${method}\n${url.pathname}`)
      .digest("hex");
    if (headers.get("x-signature") !== expected) return new Response("{}", { status: 401 });
    const call: Call = {
      method,
      path: url.pathname,
      search: url.search,
      headers,
      body: init?.body,
    };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

export const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

export const workerJob = (over: Record<string, unknown> = {}) => ({
  id: JOB,
  filename: "song.mp3",
  status: "done",
  progress: 100,
  options: { mode: "both", polish: "off", split_lead: false, stems: 2, quality: "standard" },
  created_at: 1700000000,
  bpm: 120,
  key: "A minor",
  error_code: null,
  error_message: null,
  stems: [{ kind: "vocals", format: "mp3", file: "vocals.mp3", duration_s: 10 }],
  ...over,
});
