import { guard, jsonError, validJobId } from "@/lib/server/http";
import { proxyFile } from "@/lib/server/proxy-file";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // large stems and zips stream through this route

const STEM_FILE = /^[a-z_]+\.(wav|mp3)$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; file: string }> },
) {
  const { id, file } = await params;
  if (!validJobId(id) || !STEM_FILE.test(file))
    return jsonError(404, "File not found.", "NOT_FOUND");
  return guard(() => proxyFile(`/jobs/${id}/stems/${file}`, request), {
    route: "GET /api/jobs/:id/stems/:file",
    jobId: id,
  });
}
