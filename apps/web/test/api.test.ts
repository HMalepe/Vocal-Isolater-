import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetEnvCacheForTests } from "@/lib/server/env";
import { signHeaders } from "@/lib/server/worker";
import { GET as getJob, DELETE as deleteJob } from "@/app/api/jobs/[id]/route";
import { GET as listJobs, POST as createJob } from "@/app/api/jobs/route";
import { POST as cancelJob } from "@/app/api/jobs/[id]/cancel/route";
import { GET as getStem } from "@/app/api/jobs/[id]/stems/[file]/route";
import { GET as getZip } from "@/app/api/jobs/[id]/zip/route";
import { BASE, JOB, SECRET, installFakeWorker, json, workerJob } from "./fake-worker";

const ctx = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
let restore: () => void = () => {};

beforeEach(() => {
  process.env.MODAL_BASE_URL = BASE;
  process.env.WORKER_SECRET = SECRET;
  resetEnvCacheForTests();
});
afterEach(() => restore());

describe("signing", () => {
  it("matches the Python worker's signature byte for byte", () => {
    // Value produced by apps/worker/service/security.py sign(secret,'POST','/jobs',1700000000)
    expect(signHeaders("0123456789abcdef-secret", "POST", "/jobs", 1700000000)).toEqual({
      "x-timestamp": "1700000000",
      "x-signature": "4a3d43d7f4a5454fefb89477eae3398b61f4ca16374d5fe3ebffc0dafaac464d",
    });
  });
});

describe("GET /api/jobs/:id", () => {
  it("returns a typed view with same-origin stem URLs and no secrets", async () => {
    const w = installFakeWorker(() => json(workerJob()));
    restore = w.restore;
    const res = await getJob(new Request("http://x/api/jobs/" + JOB), ctx({ id: JOB }));
    const text = await res.text();
    expect(res.status).toBe(200);
    const body = JSON.parse(text);
    expect(body.stems[0]).toMatchObject({
      kind: "vocals",
      url: `/api/jobs/${JOB}/stems/vocals.mp3`,
      peaksUrl: `/api/jobs/${JOB}/peaks/vocals`,
    });
    expect(body.bpm).toBe(120);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain("modal.run");
    expect(w.calls[0]?.headers.get("x-signature")).toBeTruthy();
  });

  it.each(["../etc/passwd", "short", "Z".repeat(32)])(
    "rejects malformed id %s without calling the worker",
    async (id) => {
      const w = installFakeWorker(() => json({}));
      restore = w.restore;
      const res = await getJob(new Request("http://x"), ctx({ id }));
      expect(res.status).toBe(404);
      expect(w.calls).toHaveLength(0);
    },
  );

  it("maps worker 404 / 401 / 500 to friendly errors", async () => {
    for (const [status, expected, code] of [
      [404, 404, "NOT_FOUND"],
      [401, 502, "WORKER_AUTH"],
      [500, 502, "WORKER_ERROR"],
    ] as const) {
      const w = installFakeWorker(() => json({ detail: "boom traceback" }, status));
      const res = await getJob(new Request("http://x"), ctx({ id: JOB }));
      const body = await res.json();
      expect(res.status).toBe(expected);
      expect(body.code).toBe(code);
      expect(JSON.stringify(body)).not.toContain("traceback");
      w.restore();
    }
  });

  it("returns 503 when the worker is unreachable", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new TypeError("fetch failed"))) as typeof fetch;
    restore = () => (globalThis.fetch = original);
    const res = await getJob(new Request("http://x"), ctx({ id: JOB }));
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("WORKER_DOWN");
  });

  it("explains missing configuration", async () => {
    delete process.env.WORKER_SECRET;
    resetEnvCacheForTests();
    const res = await getJob(new Request("http://x"), ctx({ id: JOB }));
    expect(res.status).toBe(500);
    expect((await res.json()).code).toBe("NOT_CONFIGURED");
  });
});

describe("POST /api/jobs", () => {
  const form = () => {
    const f = new FormData();
    f.set("file", new File([new Uint8Array(100)], "song.mp3", { type: "audio/mpeg" }));
    f.set("options", JSON.stringify({ polish: "light" }));
    return f;
  };
  const upload = async (over: Record<string, string> = {}) => {
    const req = new Request("http://x/api/jobs", { method: "POST", body: form() });
    const bytes = new Uint8Array(await req.clone().arrayBuffer());
    return new Request("http://x/api/jobs", {
      method: "POST",
      body: bytes,
      headers: {
        "content-type": req.headers.get("content-type")!,
        "content-length": String(bytes.length),
        ...over,
      },
    });
  };

  it("forwards the multipart body to the worker and returns 202 {jobId}", async () => {
    const w = installFakeWorker(() => json({ jobId: JOB }, 202));
    restore = w.restore;
    const res = await createJob(await upload());
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ jobId: JOB });
    expect(w.calls[0]).toMatchObject({ method: "POST", path: "/jobs" });
    expect(w.calls[0]?.headers.get("content-type")).toMatch(/^multipart\/form-data; boundary=/);
  });

  it("rejects non-multipart, oversize and length-less uploads before contacting the worker", async () => {
    const w = installFakeWorker(() => json({ jobId: JOB }, 202));
    restore = w.restore;
    const bad = await createJob(
      new Request("http://x", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }),
    );
    expect(bad.status).toBe(415);
    const big = await createJob(await upload({ "content-length": String(101 * 1024 * 1024) }));
    expect(big.status).toBe(413);
    const noLen = await createJob(await upload({ "content-length": "" }));
    expect(noLen.status).toBe(411);
    expect(w.calls).toHaveLength(0);
  });

  it("maps worker validation failures to friendly copy", async () => {
    for (const [status, code] of [
      [415, "BAD_TYPE"],
      [413, "TOO_LARGE"],
      [422, "INVALID"],
    ] as const) {
      const w = installFakeWorker(() => json({ detail: "invalid options" }, status));
      const res = await createJob(await upload());
      expect((await res.json()).code).toBe(code);
      w.restore();
    }
  });
});

describe("lists, cancel, delete", () => {
  it("lists jobs as views", async () => {
    const w = installFakeWorker(() =>
      json({
        jobs: [
          workerJob(),
          workerJob({ status: "failed", error_code: "TOO_LONG", error_message: "Too long" }),
        ],
      }),
    );
    restore = w.restore;
    const body = await (await listJobs()).json();
    expect(body.jobs).toHaveLength(2);
    expect(body.jobs[1]).toMatchObject({ status: "failed", errorCode: "TOO_LONG" });
  });
  it("cancels and deletes via signed worker calls", async () => {
    const w = installFakeWorker((c) =>
      c.method === "DELETE" ? new Response(null, { status: 204 }) : json({ status: "canceled" }),
    );
    restore = w.restore;
    expect(
      await (await cancelJob(new Request("http://x", { method: "POST" }), ctx({ id: JOB }))).json(),
    ).toEqual({ status: "canceled" });
    expect(
      (await deleteJob(new Request("http://x", { method: "DELETE" }), ctx({ id: JOB }))).status,
    ).toBe(204);
    expect(w.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `POST /jobs/${JOB}/cancel`,
      `DELETE /jobs/${JOB}`,
    ]);
  });
});

describe("file proxy", () => {
  it("forwards Range and passes through partial content", async () => {
    const w = installFakeWorker((c) => {
      expect(c.headers.get("range")).toBe("bytes=2-4");
      return new Response("234", {
        status: 206,
        headers: {
          "content-type": "audio/mpeg",
          "content-range": "bytes 2-4/10",
          "accept-ranges": "bytes",
        },
      });
    });
    restore = w.restore;
    const res = await getStem(
      new Request("http://x", { headers: { range: "bytes=2-4" } }),
      ctx({ id: JOB, file: "vocals.mp3" }),
    );
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(await res.text()).toBe("234");
  });
  it("rejects traversal-style names and bad zip formats", async () => {
    const w = installFakeWorker(() => json({}));
    restore = w.restore;
    for (const file of ["../meta.json", "meta.json", "a.exe", "vocals.mp3/../x"]) {
      expect((await getStem(new Request("http://x"), ctx({ id: JOB, file }))).status).toBe(404);
    }
    expect((await getZip(new Request("http://x/zip?format=exe"), ctx({ id: JOB }))).status).toBe(
      422,
    );
    expect(w.calls).toHaveLength(0);
  });
  it("proxies the zip with the chosen format", async () => {
    const w = installFakeWorker(
      () => new Response("PK", { headers: { "content-type": "application/zip" } }),
    );
    restore = w.restore;
    const res = await getZip(new Request("http://x/zip?format=wav"), ctx({ id: JOB }));
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(w.calls[0]?.search).toBe("?format=wav");
  });
});

describe("structured logging", () => {
  it("logs one JSON line per request with job_id and never the secret or URL", async () => {
    const w = installFakeWorker(() => json(workerJob()));
    restore = w.restore;
    const lines: string[] = [];
    const orig = console.log;
    console.log = (l: string) => lines.push(l);
    try {
      await getJob(new Request("http://x"), ctx({ id: JOB }));
    } finally {
      console.log = orig;
    }
    expect(lines).toHaveLength(1);
    const rec = JSON.parse(lines[0]!);
    expect(rec).toMatchObject({
      level: "info",
      service: "web",
      event: "api",
      route: "GET /api/jobs/:id",
      status: 200,
      job_id: JOB,
    });
    expect(typeof rec.ms).toBe("number");
    expect(lines[0]).not.toContain(SECRET);
    expect(lines[0]).not.toContain("modal.run");
  });
  it("logs worker failures at error level", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new TypeError("down"))) as typeof fetch;
    restore = () => (globalThis.fetch = original);
    const lines: string[] = [];
    const orig = console.error;
    console.error = (l: string) => lines.push(l);
    try {
      await getJob(new Request("http://x"), ctx({ id: JOB }));
    } finally {
      console.error = orig;
    }
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: "error", status: 503 });
  });
});
