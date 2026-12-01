import "server-only";
import { createHmac } from "node:crypto";
import { serverEnv } from "./env";

/** Same scheme as apps/worker/service/security.py: HMAC(secret, "{ts}\n{METHOD}\n{path}"). */
export function signHeaders(
  secret: string,
  method: string,
  path: string,
  ts = Math.floor(Date.now() / 1000),
) {
  const sig = createHmac("sha256", secret)
    .update(`${ts}\n${method.toUpperCase()}\n${path}`)
    .digest("hex");
  return { "x-timestamp": String(ts), "x-signature": sig };
}

export class WorkerUnavailable extends Error {}

type Init = {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  search?: string;
};

/** Signed request to the Modal worker. `path` is the worker path (no query). */
export async function workerFetch(path: string, init: Init = {}): Promise<Response> {
  const { MODAL_BASE_URL, WORKER_SECRET } = serverEnv();
  const method = init.method ?? "GET";
  const url = new URL(MODAL_BASE_URL);
  const signedPath = `${url.pathname.replace(/\/$/, "")}${path}`;
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(signHeaders(WORKER_SECRET, method, signedPath)))
    headers.set(k, v);
  try {
    return await fetch(`${MODAL_BASE_URL}${path}${init.search ?? ""}`, {
      method,
      headers,
      body: init.body ?? null,
      // streaming request bodies need half-duplex in Node's fetch
      ...(init.body ? ({ duplex: "half" } as object) : {}),
      cache: "no-store",
    });
  } catch {
    throw new WorkerUnavailable("worker unreachable");
  }
}
