import { NextResponse } from "next/server";
import { friendlyFromWorker, guard, jsonError, validJobId } from "@/lib/server/http";
import { toJobView } from "@/lib/server/job-view";
import { workerFetch } from "@/lib/server/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!validJobId(id)) return jsonError(404, "That job doesn't exist.", "NOT_FOUND");
  return guard(
    async () => {
      const res = await workerFetch(`/jobs/${id}`);
      if (!res.ok) return friendlyFromWorker(res.status);
      return NextResponse.json(toJobView(await res.json()));
    },
    { route: "GET /api/jobs/:id", jobId: id },
  );
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!validJobId(id)) return jsonError(404, "That job doesn't exist.", "NOT_FOUND");
  return guard(
    async () => {
      const res = await workerFetch(`/jobs/${id}`, { method: "DELETE" });
      if (!res.ok) return friendlyFromWorker(res.status);
      return new NextResponse(null, { status: 204 });
    },
    { route: "DELETE /api/jobs/:id", jobId: id },
  );
}
