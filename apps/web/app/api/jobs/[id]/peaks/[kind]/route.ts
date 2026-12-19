import { guard, jsonError, validJobId } from "@/lib/server/http";
import { proxyFile } from "@/lib/server/proxy-file";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // large stems and zips stream through this route

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id, kind } = await params;
  if (!validJobId(id) || !/^[a-z_]+$/.test(kind))
    return jsonError(404, "File not found.", "NOT_FOUND");
  return guard(() => proxyFile(`/jobs/${id}/peaks/${kind}`, request), {
    route: "GET /api/jobs/:id/peaks/:kind",
    jobId: id,
  });
}
