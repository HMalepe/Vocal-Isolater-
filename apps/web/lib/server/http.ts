import "server-only";
import { NextResponse } from "next/server";
import { JOB_ID_RE } from "@stemcraft/shared";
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

export async function guard<T>(fn: () => Promise<T>): Promise<T | NextResponse> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof WorkerUnavailable) return unavailable();
    if (e instanceof Error && e.message.startsWith("Worker not configured")) {
      return jsonError(500, e.message, "NOT_CONFIGURED");
    }
    return jsonError(500, "Something went wrong on our side.", "INTERNAL");
  }
}
