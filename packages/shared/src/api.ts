import { z } from "zod";
import { ErrorCode, JobOptions, JobStatus } from "./job";
import { StemFormat, StemKind } from "./stem";

/** A stem as returned by `/api/jobs/:id` (URLs are same-origin Next.js routes). */
export const StemView = z.object({
  kind: StemKind,
  format: StemFormat,
  file: z.string(),
  durationS: z.number().nullable(),
  url: z.string(),
  peaksUrl: z.string(),
});
export type StemView = z.infer<typeof StemView>;

export const JobView = z.object({
  id: z.string(),
  filename: z.string(),
  status: JobStatus,
  progress: z.number().int().min(0).max(100),
  options: JobOptions,
  createdAt: z.number(),
  processingS: z.number().nullable(),
  bpm: z.number().nullable(),
  key: z.string().nullable(),
  errorCode: ErrorCode.nullable(),
  errorMessage: z.string().nullable(),
  stems: z.array(StemView),
});
export type JobView = z.infer<typeof JobView>;

export const ApiError = z.object({ error: z.string(), code: z.string().optional() });
export type ApiError = z.infer<typeof ApiError>;
