import "server-only";
import { workerFetch } from "./worker";
import { friendlyFromWorker } from "./http";

const PASS_THROUGH = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "content-disposition",
];

/** Streams a worker file to the browser, forwarding Range so the player can seek. */
export async function proxyFile(path: string, request: Request, search = ""): Promise<Response> {
  const range = request.headers.get("range");
  const res = await workerFetch(path, { search, headers: range ? { range } : undefined });
  if (!res.ok && res.status !== 206) return friendlyFromWorker(res.status);
  const headers = new Headers();
  for (const h of PASS_THROUGH) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set("cache-control", "private, max-age=3600");
  return new Response(res.body, { status: res.status, headers });
}
