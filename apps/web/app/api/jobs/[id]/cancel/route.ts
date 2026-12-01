import { NextResponse } from "next/server";
import { friendlyFromWorker, guard, jsonError, validJobId } from "@/lib/server/http";
import { workerFetch } from "@/lib/server/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validJobId(id)) return jsonError(404, "That job doesn't exist.", "NOT_FOUND");
  return guard(
    async () => {
      const res = await workerFetch(`/jobs/${id}/cancel`, { method: "POST" });
      if (!res.ok) return friendlyFromWorker(res.status);
      return NextResponse.json(await res.json());
    },
    { route: "POST /api/jobs/:id/cancel", jobId: id },
  );
}
