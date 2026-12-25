import { z } from "zod";

/** Every stem kind a job can produce (docs/ARCHITECTURE.md §3). */
export const STEM_KINDS = [
  "original",
  "vocals",
  "vocals_polished",
  "instrumental",
  "lead",
  "backing",
  "drums",
  "kick",
  "snare",
  "toms",
  "hihat",
  "ride",
  "crash",
  "bass",
  "other",
  "guitar",
  "piano",
] as const;
export const StemKind = z.enum(STEM_KINDS);
export type StemKind = z.infer<typeof StemKind>;

/** Stem colours (docs/DESIGN_SYSTEM.md). vocals_polished reuses the vocals colour. */
export const STEM_COLORS: Record<StemKind, string> = {
  original: "#E5E7EB",
  vocals: "#A78BFA",
  vocals_polished: "#A78BFA",
  instrumental: "#22D3EE",
  lead: "#C4B5FD",
  backing: "#7C3AED",
  drums: "#F59E0B",
  kick: "#D97706", // the drum-kit parts share the drums' amber family
  snare: "#F59E0B",
  toms: "#B45309",
  hihat: "#FBBF24",
  ride: "#FCD34D",
  crash: "#FDE68A",
  bass: "#F43F5E",
  other: "#94A3B8",
  guitar: "#84CC16",
  piano: "#EC4899",
};

export const StemFormat = z.enum(["wav", "mp3"]);
export type StemFormat = z.infer<typeof StemFormat>;

export const Stem = z.object({
  id: z.string().uuid(),
  jobId: z.string().uuid(),
  kind: StemKind,
  storagePath: z.string(),
  format: StemFormat,
  durationS: z.number().nonnegative().nullable(),
  peaksPath: z.string().nullable(),
  createdAt: z.string(),
});
export type Stem = z.infer<typeof Stem>;

/** Display order of lanes in the player (original first, then vocals family, then the music). */
export const LANE_ORDER: readonly StemKind[] = [
  "original",
  "vocals",
  "vocals_polished",
  "lead",
  "backing",
  "instrumental",
  "drums",
  "kick",
  "snare",
  "toms",
  "hihat",
  "ride",
  "crash",
  "bass",
  "other",
  "guitar",
  "piano",
];

export const STEM_LABELS: Record<StemKind, string> = {
  original: "Original",
  vocals: "Vocals",
  vocals_polished: "Vocals (polished)",
  lead: "Lead vocal",
  backing: "Backing vocals",
  instrumental: "Instrumental",
  drums: "Drums",
  kick: "Kick",
  snare: "Snare",
  toms: "Toms",
  hihat: "Hi-hat",
  ride: "Ride",
  crash: "Crash",
  bass: "Bass",
  other: "Other",
  guitar: "Guitar",
  piano: "Piano",
};

export const compareKinds = (a: StemKind, b: StemKind) =>
  LANE_ORDER.indexOf(a) - LANE_ORDER.indexOf(b);
