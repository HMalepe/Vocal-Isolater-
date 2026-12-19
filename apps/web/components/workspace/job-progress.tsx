"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { JobView } from "@stemcraft/shared";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { etaSeconds, formatClock, stageStates, stagesFor } from "@/lib/pipeline-stages";

export function JobProgress({
  job,
  startedAt,
  offline,
  onCancel,
  cancelling,
}: {
  job: JobView;
  startedAt: number;
  offline: boolean;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const reduce = useReducedMotion();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const stages = stagesFor(job.options);
  const states = stageStates(stages, job.status);
  const active = stages[states.indexOf("active")];
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const eta = etaSeconds(elapsed, job.progress);

  return (
    <section
      aria-labelledby="progress-title"
      className="space-y-6 rounded-3xl border border-border bg-surface-1 p-6 sm:p-8"
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 id="progress-title" className="text-xl font-semibold">
            {job.status === "queued" ? "Waiting for a GPU…" : (active?.active ?? "Working…")}
          </h1>
          <p className="truncate text-sm text-text-dim" title={job.filename}>
            {job.filename}
          </p>
        </div>
        <p className="text-4xl font-semibold" data-timecode aria-hidden>
          {job.progress}
          <span className="text-xl text-text-dim">%</span>
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={job.progress}
        aria-label="Job progress"
        className="h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <motion.div
          className="h-full rounded-full bg-accent-gradient"
          animate={{ width: `${job.progress}%` }}
          transition={reduce ? { duration: 0 } : { duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      <ol className="space-y-3" aria-label="Stages">
        {stages.map((s, i) => {
          const st = states[i];
          return (
            <li
              key={s.id}
              className="flex items-center gap-3"
              aria-current={st === "active" ? "step" : undefined}
            >
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full border text-xs transition-colors duration-250",
                  st === "done" && "border-transparent bg-success text-[#07080B]",
                  st === "active" && "border-stem-vocals text-stem-vocals",
                  st === "pending" && "border-border text-text-dim",
                )}
              >
                {st === "done" ? (
                  <Check className="size-4" aria-hidden />
                ) : st === "active" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={cn("text-sm", st === "pending" ? "text-text-dim" : "text-foreground")}
              >
                {s.label}
                <span className="sr-only">
                  {st === "done" ? " — done" : st === "active" ? " — in progress" : " — waiting"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm text-text-dim">
        <p data-timecode>
          {formatClock(elapsed)} elapsed{eta !== null ? ` · ~${formatClock(eta)} left` : ""}
        </p>
        <Button variant="outline" size="sm" onClick={onCancel} loading={cancelling}>
          Cancel
        </Button>
      </div>
      {offline ? (
        <p role="status" className="rounded-[10px] bg-surface-2 px-3 py-2 text-sm">
          Connection lost — still trying to reach the worker. Your job keeps running.
        </p>
      ) : null}
    </section>
  );
}
