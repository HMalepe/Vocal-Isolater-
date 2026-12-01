import "server-only";

type Fields = Record<string, unknown>;

/** One JSON object per line (Vercel/any log drain friendly). `job_id` is included wherever known. */
export function log(level: "info" | "warn" | "error", event: string, fields: Fields = {}) {
  const line = JSON.stringify({ ts: Date.now() / 1000, level, service: "web", event, ...fields });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

/** Times a route handler and logs the outcome. Never logs secrets, bodies or file contents. */
export async function logged(
  route: string,
  fields: Fields,
  fn: () => Promise<Response>,
): Promise<Response> {
  const t0 = performance.now();
  try {
    const res = await fn();
    log(res.status >= 500 ? "error" : res.status >= 400 ? "warn" : "info", "api", {
      route,
      status: res.status,
      ms: Math.round(performance.now() - t0),
      ...fields,
    });
    return res;
  } catch (e) {
    log("error", "api_crash", {
      route,
      ms: Math.round(performance.now() - t0),
      error: e instanceof Error ? e.name : "unknown",
      ...fields,
    });
    throw e;
  }
}
