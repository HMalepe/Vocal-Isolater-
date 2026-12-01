import { z } from "zod";

export const JOB_STATUSES = [
  "queued",
  "downloading",
  "separating",
  "polishing",
  "splitting",
  "encoding",
  "done",
  "failed",
  "canceled",
] as const;
export const JobStatus = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatus>;

export const TERMINAL_STATUSES: readonly JobStatus[] = ["done", "failed", "canceled"];
export const isTerminal = (s: JobStatus): boolean => TERMINAL_STATUSES.includes(s);

export const SeparationMode = z.enum(["vocals", "instrumental", "both"]);
export type SeparationMode = z.infer<typeof SeparationMode>;

export const PolishPreset = z.enum(["off", "light", "studio"]);
export type PolishPreset = z.infer<typeof PolishPreset>;

export const JobOptions = z.object({
  mode: SeparationMode.default("both"),
  polish: PolishPreset.default("off"),
  split_lead: z.boolean().default(false),
  stems: z.union([z.literal(2), z.literal(4), z.literal(6)]).default(2),
  quality: z.enum(["standard", "max"]).default("standard"),
});
export type JobOptions = z.infer<typeof JobOptions>;

export const ErrorCode = z.enum([
  "INVALID_AUDIO",
  "TOO_LONG",
  "MODEL_FAILED",
  "TIMEOUT",
  "STORAGE_FAILED",
  "UNKNOWN",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** Credit cost: 1 per song; lead/backing split and max quality are +1 each (docs/PRD.md §5). */
export function creditCost(o: JobOptions): number {
  return 1 + (o.split_lead ? 1 : 0) + (o.quality === "max" ? 1 : 0);
}

export const CreateJobRequest = z.object({
  inputPath: z.string().min(1),
  options: JobOptions,
});
export type CreateJobRequest = z.infer<typeof CreateJobRequest>;

export const SignUploadRequest = z.object({
  filename: z.string().min(1).max(255),
  size: z
    .number()
    .int()
    .positive()
    .max(100 * 1024 * 1024),
  mime: z.string().min(1),
});
export type SignUploadRequest = z.infer<typeof SignUploadRequest>;
