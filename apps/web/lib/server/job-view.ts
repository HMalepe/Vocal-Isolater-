import "server-only";
import { JobView, type ErrorCode } from "@stemcraft/shared";
import { z } from "zod";

/** Shape of a job as returned by the worker (apps/worker/service/api.py). */
const WorkerJob = z.object({
  id: z.string(),
  filename: z.string(),
  status: JobView.shape.status,
  progress: z.number().default(0),
  options: z.unknown(),
  created_at: z.number(),
  started_at: z.number().nullish(),
  finished_at: z.number().nullish(),
  bpm: z.number().nullish(),
  key: z.string().nullish(),
  error_code: z.string().nullish(),
  error_message: z.string().nullish(),
  stems: z
    .array(
      z.object({
        kind: z.string(),
        format: z.string(),
        file: z.string(),
        duration_s: z.number().nullish(),
      }),
    )
    .default([]),
});

const ERROR_CODES = [
  "INVALID_AUDIO",
  "TOO_LONG",
  "MODEL_FAILED",
  "TIMEOUT",
  "STORAGE_FAILED",
  "UNKNOWN",
];

/** Worker job → UI-facing JobView, with stem URLs rewritten to same-origin /api routes. */
export function toJobView(raw: unknown): JobView {
  const w = WorkerJob.parse(raw);
  const code =
    w.error_code && ERROR_CODES.includes(w.error_code) ? (w.error_code as ErrorCode) : null;
  return JobView.parse({
    id: w.id,
    filename: w.filename,
    status: w.status,
    progress: Math.round(w.progress),
    options: w.options,
    createdAt: w.created_at,
    processingS:
      w.started_at && w.finished_at ? Math.round((w.finished_at - w.started_at) * 10) / 10 : null,
    bpm: w.bpm ?? null,
    key: w.key ?? null,
    errorCode: code ?? (w.error_code ? "UNKNOWN" : null),
    errorMessage: w.error_message ?? null,
    stems: w.stems.map((s) => ({
      kind: s.kind,
      format: s.format,
      file: s.file,
      durationS: s.duration_s ?? null,
      url: `/api/jobs/${w.id}/stems/${s.file}`,
      peaksUrl: `/api/jobs/${w.id}/peaks/${s.kind}`,
    })),
  });
}
