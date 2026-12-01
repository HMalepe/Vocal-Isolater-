import { NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES } from "@stemcraft/shared";
import { friendlyFromWorker, guard, jsonError } from "@/lib/server/http";
import { toJobView } from "@/lib/server/job-view";
import { workerFetch } from "@/lib/server/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// multipart overhead allowance on top of the file limit
const MAX_BODY = MAX_UPLOAD_BYTES + 64 * 1024;

export async function POST(request: Request) {
  return guard(
    async () => {
      const type = request.headers.get("content-type") ?? "";
      if (!type.toLowerCase().startsWith("multipart/form-data")) {
        return jsonError(415, "Upload the file as multipart form data.", "BAD_TYPE");
      }
      const length = Number(request.headers.get("content-length"));
      if (!Number.isFinite(length) || length <= 0) {
        return jsonError(411, "Missing upload size.", "LENGTH_REQUIRED");
      }
      if (length > MAX_BODY) return jsonError(413, "File is over the 100 MB limit.", "TOO_LARGE");
      if (!request.body) return jsonError(422, "Empty upload.", "INVALID");

      // Stream straight through to the worker (never buffered here). The worker validates
      // the file type, size and options and is the authority; we map its errors to friendly copy.
      const res = await workerFetch("/jobs", {
        method: "POST",
        headers: { "content-type": type, "content-length": String(length) },
        body: request.body,
      });
      if (!res.ok) return friendlyFromWorker(res.status, await detail(res));
      const { jobId } = (await res.json()) as { jobId: string };
      return NextResponse.json({ jobId }, { status: 202 });
    },
    { route: "POST /api/jobs" },
  );
}

export async function GET() {
  return guard(
    async () => {
      const res = await workerFetch("/jobs");
      if (!res.ok) return friendlyFromWorker(res.status);
      const { jobs } = (await res.json()) as { jobs: unknown[] };
      return NextResponse.json({ jobs: jobs.map(toJobView) });
    },
    { route: "GET /api/jobs" },
  );
}

async function detail(res: Response): Promise<string | undefined> {
  try {
    const j = (await res.json()) as { detail?: unknown };
    return typeof j.detail === "string" ? j.detail : undefined;
  } catch {
    return undefined;
  }
}
