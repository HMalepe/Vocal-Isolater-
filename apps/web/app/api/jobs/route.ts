import { NextResponse } from "next/server";
import { friendlyFromWorker, guard } from "@/lib/server/http";
import { toJobView } from "@/lib/server/job-view";
import { workerFetch } from "@/lib/server/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
