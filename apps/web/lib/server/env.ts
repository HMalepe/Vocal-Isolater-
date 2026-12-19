import "server-only";
import { z } from "zod";

const schema = z.object({
  MODAL_BASE_URL: z.string().url(),
  WORKER_SECRET: z.string().min(16, "WORKER_SECRET must be at least 16 characters"),
});

let cached: z.infer<typeof schema> | null = null;

/** Server-only config, parsed once. Throws a readable error if the worker isn't configured. */
export function serverEnv() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      "Worker not configured: set MODAL_BASE_URL and WORKER_SECRET in apps/web/.env.local",
    );
  }
  cached = { ...parsed.data, MODAL_BASE_URL: parsed.data.MODAL_BASE_URL.replace(/\/+$/, "") };
  return cached;
}

export function resetEnvCacheForTests() {
  cached = null;
}
