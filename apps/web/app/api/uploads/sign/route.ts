import { NextResponse } from "next/server";
import { guard } from "@/lib/server/http";
import { serverEnv } from "@/lib/server/env";
import { signHeaders } from "@/lib/server/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Uploads go browser → worker directly: Vercel rejects request bodies over 4.5 MB, and a song is
 * bigger. We hand out the worker URL plus freshly signed headers for exactly one request
 * (POST /jobs, valid ~5 min). The signing secret itself never leaves the server.
 */
export async function POST() {
  return guard(
    async () => {
      const { MODAL_BASE_URL, WORKER_SECRET } = serverEnv();
      const path = `${new URL(MODAL_BASE_URL).pathname.replace(/\/$/, "")}/jobs`;
      return NextResponse.json(
        { url: `${MODAL_BASE_URL}/jobs`, headers: signHeaders(WORKER_SECRET, "POST", path) },
        { headers: { "cache-control": "no-store" } },
      );
    },
    { route: "POST /api/uploads/sign" },
  );
}
