import "server-only";
import { NextResponse } from "next/server";
import { JOB_ID_RE } from "@stemcraft/shared";
import { log } from "./log";
import { WorkerUnavailable } from "./worker";

export function jsonError(status: number, error: string, code?: string) {
  return NextResponse.json({ error, ...(code ? { code } : {}) }, { status });
}

export function validJobId(id: string): boolean {
  return JOB_ID_RE.test(id);
}

/** Friendly copy for worker failures; never leaks worker internals. */
export function friendlyFromWorker(status: number, detail?: string) {
  if (status === 401)
    return jsonError(
      502,
      "The worker rejected our credentials. Check WORKER_SECRET.",
      "WORKER_AUTH",
    );
  if (status === 404)
    return jsonError(404, "That job doesn't exist (it may have expired).", "NOT_FOUND");
  if (status === 413) return jsonError(413, "File is over the 100 MB limit.", "TOO_LARGE");
  if (status === 415)
    return jsonError(415, "That file isn't audio we can read. Try MP3, WAV or FLAC.", "BAD_TYPE");
  if (status === 422)
    return jsonError(
      422,
      detail && detail.length < 200 ? detail : "Those options aren't valid.",
      "INVALID",
    );
  return jsonError(502, "The worker had a problem. Try again in a moment.", "WORKER_ERROR");
}

export function unavailable() {
  return jsonError(
    503,
    "Can't reach the worker right now. Check your connection and try again.",
    "WORKER_DOWN",
  );
}

export async function guard(
  fn: () => Promise<Response>,
  ctx: { route: string; jobId?: string } = { route: "unknown" },
): Promise<Response> {
  const t0 = performance.now();
  const done = (res: Response) => {
    const ms = Math.round(performance.now() - t0);
    const level = res.status >= 500 ? "error" : res.status >= 400 ? "warn" : "info";
    log(level, "api", {
      route: ctx.route,
      status: res.status,
      ms,
      ...(ctx.jobId ? { job_id: ctx.jobId } : {}),
    });
    return res;
  };
  try {
    return done(await fn());
  } catch (e) {
    const fields = { route: ctx.route, ...(ctx.jobId ? { job_id: ctx.jobId } : {}) };
    if (e instanceof WorkerUnavailable) return done(unavailable());
    if (e instanceof Error && e.message.startsWith("Worker not configured")) {
      log("error", "not_configured", fields);
      return done(jsonError(500, e.message, "NOT_CONFIGURED"));
    }
    log("error", "api_crash", { ...fields, error: e instanceof Error ? e.name : "unknown" });
    return jsonError(500, "Something went wrong on our side.", "INTERNAL");
  }
}
