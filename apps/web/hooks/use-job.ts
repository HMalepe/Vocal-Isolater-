"use client";

import { useEffect, useRef, useState } from "react";
import { isTerminal, type JobView } from "@stemcraft/shared";
import { ApiFailure, getJob } from "@/lib/client/api";

const POLL_MS = 2000;

export type JobState =
  | { phase: "loading" }
  | { phase: "ready"; job: JobView; offline: boolean }
  | { phase: "missing" }
  | { phase: "error"; message: string };

/** Polls /api/jobs/:id every 2s until terminal; keeps the last view and flags offline blips. */
export function useJob(id: string): JobState {
  const [state, setState] = useState<JobState>({ phase: "loading" });
  const last = useRef<JobView | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;

    async function tick() {
      try {
        const job = await getJob(id, ctrl.signal);
        failures = 0;
        last.current = job;
        setState({ phase: "ready", job, offline: false });
        if (!isTerminal(job.status)) timer = setTimeout(tick, POLL_MS);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        if (e instanceof ApiFailure && e.status === 404) return setState({ phase: "missing" });
        failures += 1;
        if (last.current) setState({ phase: "ready", job: last.current, offline: true });
        else if (failures >= 3) {
          return setState({
            phase: "error",
            message: e instanceof Error ? e.message : "Couldn't load this job.",
          });
        }
        timer = setTimeout(tick, Math.min(POLL_MS * 2 ** failures, 15000));
      }
    }
    void tick();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [id]);

  return state;
}
