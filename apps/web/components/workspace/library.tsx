"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Eye, Trash2, Upload } from "lucide-react";
import type { JobView } from "@stemcraft/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DownloadMenu } from "./download-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { deleteJob, listJobs } from "@/lib/client/api";
import { cn } from "@/lib/utils";

const STATUS_COPY: Record<string, string> = {
  failed: "Failed",
  canceled: "Canceled",
  done: "Ready",
};

function chips(o: JobView["options"]): string[] {
  const out = [
    o.mode === "both" ? "Vocals + instrumental" : o.mode === "vocals" ? "Vocals" : "Instrumental",
  ];
  if (o.stems > 2) out.push(`${o.stems} stems`);
  if (o.polish !== "off") out.push(`${o.polish} polish`);
  if (o.split_lead) out.push("lead/backing");
  if (o.split_drums) out.push("drum split");
  if (o.quality === "max") out.push("max quality");
  return out;
}

export function Library() {
  const [jobs, setJobs] = useState<JobView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setJobs(await listJobs());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your library.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function remove(id: string) {
    const prev = jobs;
    setJobs((j) => j?.filter((x) => x.id !== id) ?? null);
    try {
      await deleteJob(id);
    } catch {
      setJobs(prev);
      setError("Couldn't delete that one. Try again.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Library</h1>
          <p className="text-text-dim">Kept for 30 days, then deleted automatically.</p>
        </div>
        <Link href="/" className={buttonVariants({ size: "sm" })}>
          <Upload /> Upload
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface-1 p-4 text-sm"
        >
          <AlertTriangle className="size-4 shrink-0 text-danger" aria-hidden />
          <span className="flex-1">{error}</span>
          <Button variant="outline" size="sm" onClick={load}>
            Retry
          </Button>
        </div>
      ) : null}

      {jobs === null && !error ? (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Loading library"
        >
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : null}

      {jobs?.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-1 p-12 text-center">
          <p className="text-xl font-semibold">Nothing here yet.</p>
          <p className="mt-1 text-text-dim">Drop a track and your stems will show up here.</p>
        </div>
      ) : null}

      {jobs && jobs.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.map((j) => (
            <li
              key={j.id}
              className="group relative rounded-2xl border border-border bg-surface-1 p-4 transition-colors hover:border-stem-vocals/50"
            >
              <div className="space-y-3">
                <p className="truncate pr-8 font-medium" title={j.filename}>
                  {/* stretched link: the whole card is clickable, but the link's name is just the filename */}
                  <Link
                    href={`/job/${j.id}`}
                    className="rounded after:absolute after:inset-0 after:rounded-2xl"
                  >
                    {j.filename}
                  </Link>
                </p>
                <p className="text-xs text-text-dim">
                  <time dateTime={new Date(j.createdAt * 1000).toISOString()}>
                    {new Date(j.createdAt * 1000).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                  {j.bpm ? ` · ${Math.round(j.bpm)} BPM` : ""}
                  {j.key ? ` · ${j.key}` : ""}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge
                    variant={j.status === "done" ? "secondary" : "outline"}
                    className={cn(j.status === "failed" && "text-danger")}
                  >
                    {STATUS_COPY[j.status] ?? `${j.progress}%`}
                  </Badge>
                  {chips(j.options).map((c) => (
                    <Badge key={c} variant="outline" className="text-text-dim">
                      {c}
                    </Badge>
                  ))}
                </div>
                {j.status === "done" ? (
                  <div className="relative z-10 flex gap-2 pt-1">
                    <Link
                      href={`/job/${j.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      <Eye /> View
                    </Link>
                    <DownloadMenu jobId={j.id} filename={j.filename} size="sm" />
                  </div>
                ) : null}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute right-3 top-3 z-10"
                aria-label={`Delete ${j.filename}`}
                onClick={() => remove(j.id)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
