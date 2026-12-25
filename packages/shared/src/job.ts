import { z } from "zod";

export const JOB_STATUSES = [
  "queued",
  "downloading",
  "separating",
  "polishing",
  "splitting",
  "drumsplit",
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
  split_drums: z.boolean().default(false), // needs 4 or 6 stems (the drum stem is what gets split)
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

export const JOB_ID_RE = /^[0-9a-f]{32}$/;
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
export const ALLOWED_AUDIO_EXT = [".mp3", ".wav", ".flac", ".m4a", ".ogg"] as const;
