"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { JobView } from "@stemcraft/shared";
import { StemEngine, type ContextLike } from "@/lib/audio/engine";

export type Peaks = Array<[number, number]>;
export type LaneInfo = {
  kind: string;
  mp3Url: string;
  downloads: Array<{ format: "mp3" | "wav"; url: string }>;
  peaks: Peaks | null;
};

/** Ordered, de-duplicated lane list for a job (one lane per kind, mp3 used for playback). */
export function lanesOf(job: JobView): Omit<LaneInfo, "peaks">[] {
  const byKind = new Map<string, Omit<LaneInfo, "peaks">>();
  for (const s of job.stems) {
    const lane = byKind.get(s.kind) ?? { kind: s.kind, mp3Url: "", downloads: [] };
    lane.downloads.push({ format: s.format, url: s.url });
    if (s.format === "mp3") lane.mp3Url = s.url;
    byKind.set(s.kind, lane);
  }
  return [...byKind.values()].filter((l) => l.mp3Url);
}

/**
 * Creates one engine per job, shows lanes immediately from precomputed peaks, then decodes audio
 * per lane as it arrives (lanes become playable independently).
 */
export function useStemEngine(job: JobView, order: (a: string, b: string) => number) {
  const [engine, setEngine] = useState<StemEngine | null>(null);
  const [peaks, setPeaks] = useState<Record<string, Peaks>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState<Record<string, number>>({});
  const loaded = useRef(new Set<string>());

  const lanes = lanesOf(job).sort((a, b) => order(a.kind, b.kind));
  const declared = Math.max(0, ...job.stems.map((s) => s.durationS ?? 0));

  useEffect(() => {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const eng = new StemEngine(new Ctx() as unknown as ContextLike, declared);
    for (const l of lanesOf(job)) eng.addLane(l.kind, { muted: l.kind === "original" });
    // test hook: lets e2e compare engine position against the audio clock
    if (process.env.NODE_ENV !== "production")
      (window as unknown as { __stemEngine?: StemEngine }).__stemEngine = eng;
    loaded.current = new Set();
    setEngine(eng);
    return () => {
      eng.dispose();
      setEngine(null);
    };
    // one engine per job id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  useEffect(() => {
    if (!engine) return;
    const ctrl = new AbortController();
    for (const l of lanesOf(job)) {
      const key = `${l.kind}:${attempt[l.kind] ?? 0}`;
      if (loaded.current.has(key)) continue;
      loaded.current.add(key);
      const peaksUrl = job.stems.find((s) => s.kind === l.kind)!.peaksUrl;
      fetch(peaksUrl, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("peaks"))))
        .then((p: Peaks) => setPeaks((prev) => ({ ...prev, [l.kind]: p })))
        .catch(() => {});
      fetch(l.mp3Url, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("download"))))
        .then((data) => engine.load(l.kind, data))
        .then(() => setErrors((e) => ({ ...e, [l.kind]: "" })))
        .catch((e: Error) => {
          if (e.name === "AbortError") return;
          engine.markError(l.kind);
          setErrors((prev) => ({ ...prev, [l.kind]: "Couldn't load this stem." }));
        });
    }
    return () => ctrl.abort();
  }, [engine, job, attempt]);

  const snapshot = useSyncExternalStore(
    (fn) => engine?.subscribe(fn) ?? (() => {}),
    () => engine?.getSnapshot() ?? null,
    () => null,
  );

  const retry = (kind: string) => {
    engine?.retry(kind);
    setAttempt((a) => ({ ...a, [kind]: (a[kind] ?? 0) + 1 }));
  };

  return {
    engine,
    snapshot,
    lanes: lanes.map((l) => ({ ...l, peaks: peaks[l.kind] ?? null })),
    errors,
    retry,
  };
}
