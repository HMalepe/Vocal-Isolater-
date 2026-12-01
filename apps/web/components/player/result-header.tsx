import { Download, Plus } from "lucide-react";
import Link from "next/link";
import type { JobView } from "@stemcraft/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

function chips(o: JobView["options"]): string[] {
  const out = [
    o.mode === "both" ? "Vocals + instrumental" : o.mode === "vocals" ? "Vocals" : "Instrumental",
  ];
  if (o.stems > 2) out.push(`${o.stems} stems`);
  if (o.polish !== "off") out.push(`${o.polish} polish`);
  if (o.split_lead) out.push("lead / backing");
  if (o.quality === "max") out.push("max quality");
  return out;
}

export function ResultHeader({ job }: { job: JobView }) {
  const facts = [
    job.bpm ? `${Math.round(job.bpm)} BPM` : null,
    job.key,
    job.processingS ? `processed in ${Math.round(job.processingS)} s` : null,
  ].filter(Boolean);
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Clean. Ready to download.</h1>
        <p className="truncate text-text-dim" title={job.filename}>
          {job.filename}
          {facts.length ? <span data-timecode> · {facts.join(" · ")}</span> : null}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {chips(job.options).map((c) => (
            <Badge key={c} variant="outline" className="text-text-dim">
              {c}
            </Badge>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={`/api/jobs/${job.id}/zip?format=mp3`}
          className={buttonVariants({ variant: "outline" })}
        >
          <Download /> All (MP3)
        </a>
        <a
          href={`/api/jobs/${job.id}/zip?format=wav`}
          className={buttonVariants({ variant: "outline" })}
        >
          <Download /> All (WAV)
        </a>
        <Link href="/" className={buttonVariants()}>
          <Plus /> New track
        </Link>
      </div>
    </header>
  );
}
