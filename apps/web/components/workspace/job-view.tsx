"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Download, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cancelJob } from "@/lib/client/api";
import { useJob } from "@/hooks/use-job";
import { cn } from "@/lib/utils";
import { JobProgress } from "./job-progress";
import { JOB_START_KEY } from "./workspace";

function Notice({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-xl space-y-4 rounded-3xl border border-border bg-surface-1 p-8 text-center"
    >
      <AlertTriangle className="mx-auto size-8 text-danger" aria-hidden />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-text-dim">{body}</p>
      {action}
    </div>
  );
}

const newTrack = (
  <Link href="/" className={cn(buttonVariants({ size: "lg" }))}>
    <Plus /> New track
  </Link>
);

export function JobPage({ id }: { id: string }) {
  const router = useRouter();
  const state = useJob(id);
  const [cancelling, setCancelling] = useState(false);
  const [startedAt] = useState(() => {
    try {
      const v = sessionStorage.getItem(JOB_START_KEY(id));
      if (v) return Number(v);
    } catch {}
    return Date.now();
  });

  if (state.phase === "loading") {
    return (
      <div className="mx-auto max-w-2xl space-y-4" aria-busy="true" aria-label="Loading job">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-64 w-full rounded-3xl" />
      </div>
    );
  }
  if (state.phase === "missing") {
    return (
      <Notice
        title="Job not found"
        body="It may have expired — jobs are kept for 30 days."
        action={newTrack}
      />
    );
  }
  if (state.phase === "error") {
    return (
      <Notice
        title="Can't reach the worker"
        body={state.message}
        action={<Button onClick={() => router.refresh()}>Try again</Button>}
      />
    );
  }

  const { job, offline } = state;
  if (job.status === "failed") {
    return (
      <Notice
        title="That one didn't work"
        body={job.errorMessage ?? "Something went wrong while processing this track."}
        action={newTrack}
      />
    );
  }
  if (job.status === "canceled") {
    return (
      <Notice title="Canceled" body="No stems were made. Nothing was kept." action={newTrack} />
    );
  }
  if (job.status === "done") {
    return <ResultSummary job={job} />;
  }
  return (
    <div className="mx-auto max-w-2xl">
      <JobProgress
        job={job}
        startedAt={startedAt}
        offline={offline}
        cancelling={cancelling}
        onCancel={async () => {
          setCancelling(true);
          try {
            await cancelJob(id);
            router.push("/");
          } catch {
            setCancelling(false);
          }
        }}
      />
    </div>
  );
}

/** Placeholder result view; Phase 8 replaces this with the full StemPlayer. */
function ResultSummary({ job }: { job: import("@stemcraft/shared").JobView }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Clean. Ready to download.</h1>
        <p className="text-text-dim">
          {job.filename}
          {job.bpm ? ` · ${Math.round(job.bpm)} BPM` : ""}
          {job.key ? ` · ${job.key}` : ""}
        </p>
      </div>
      <ul
        className="divide-y divide-border rounded-2xl border border-border bg-surface-1"
        aria-label="Stems"
      >
        {job.stems
          .filter((s) => s.format === "mp3")
          .map((s) => (
            <li key={s.file} className="flex items-center justify-between gap-3 p-4">
              <span className="capitalize">{s.kind.replace("_", " ")}</span>
              <a
                href={s.url}
                download
                className={buttonVariants({ variant: "outline", size: "sm" })}
                aria-label={`Download ${s.kind} MP3`}
              >
                <Download /> MP3
              </a>
            </li>
          ))}
      </ul>
      <div className="flex gap-3">
        <a href={`/api/jobs/${job.id}/zip?format=mp3`} className={buttonVariants({ size: "lg" })}>
          <Download /> Download all
        </a>
        {newTrack}
      </div>
    </div>
  );
}
