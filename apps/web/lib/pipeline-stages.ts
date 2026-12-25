import type { JobOptions, JobStatus } from "@stemcraft/shared";

export type StageId =
  "downloading" | "separating" | "polishing" | "splitting" | "drumsplit" | "encoding";
export type Stage = { id: StageId; label: string; active: string };

const ALL: Record<StageId, Stage> = {
  downloading: { id: "downloading", label: "Prepare", active: "Reading your track…" },
  separating: { id: "separating", label: "Separate", active: "Pulling the vocals…" },
  polishing: { id: "polishing", label: "Polish", active: "Removing reverb…" },
  splitting: { id: "splitting", label: "Split", active: "Splitting harmonies…" },
  drumsplit: { id: "drumsplit", label: "Drums", active: "Splitting the drum kit…" },
  encoding: { id: "encoding", label: "Export", active: "Exporting stems…" },
};

/** Stages the worker will actually run for these options (mirrors apps/worker pipeline.run.plan). */
export function stagesFor(
  o: Pick<JobOptions, "polish" | "split_lead" | "stems"> & { split_drums?: boolean },
): Stage[] {
  const ids: StageId[] = ["downloading", "separating"];
  if (o.polish !== "off") ids.push("polishing");
  if (o.split_lead) ids.push("splitting");
  if (o.split_drums) ids.push("drumsplit");
  ids.push("encoding");
  return ids.map((id) => {
    const s = { ...ALL[id] };
    if (id === "separating")
      s.active = o.stems > 2 ? "Separating every stem…" : "Pulling the vocals…";
    if (id === "polishing")
      s.active = o.polish === "studio" ? "Removing reverb and noise…" : "Removing reverb…";
    return s;
  });
}

export type StageState = "done" | "active" | "pending";

/** The worker reports "queued" before any stage starts and "done"/"failed" after. */
export function stageStates(stages: Stage[], status: JobStatus): StageState[] {
  if (status === "done") return stages.map(() => "done");
  const idx = stages.findIndex((s) => s.id === status);
  if (status === "queued" || idx === -1) {
    return stages.map(() => "pending");
  }
  return stages.map((_, i) => (i < idx ? "done" : i === idx ? "active" : "pending"));
}

/** ETA in seconds from linear extrapolation; null until there's enough signal. */
export function etaSeconds(elapsedS: number, progress: number): number | null {
  if (progress < 5 || progress >= 100 || elapsedS < 3) return null;
  return Math.max(0, Math.round((elapsedS * (100 - progress)) / progress));
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
