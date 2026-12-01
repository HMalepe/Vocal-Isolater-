import { guard, jsonError, validJobId } from "@/lib/server/http";
import { proxyFile } from "@/lib/server/proxy-file";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // large stems and zips stream through this route

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validJobId(id)) return jsonError(404, "That job doesn't exist.", "NOT_FOUND");
  const format = new URL(request.url).searchParams.get("format") ?? "mp3";
  if (format !== "mp3" && format !== "wav")
    return jsonError(422, "format must be mp3 or wav.", "INVALID");
  return guard(() => proxyFile(`/jobs/${id}/zip`, request, `?format=${format}`), {
    route: "GET /api/jobs/:id/zip",
    jobId: id,
  });
}
