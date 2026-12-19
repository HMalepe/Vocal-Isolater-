"use client";

import { ChevronDown, Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** "Download" CTA: every stem of a job as one zip, MP3 or WAV. */
export function DownloadMenu({
  jobId,
  filename,
  size = "default",
}: {
  jobId: string;
  filename: string;
  size?: "default" | "sm";
}) {
  const base = filename.replace(/\.[^.]+$/, "");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Download ${filename}`}
        className={cn(buttonVariants({ variant: "outline", size }))}
      >
        <Download /> Download <ChevronDown className="opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          render={
            <a
              href={`/api/jobs/${jobId}/zip?format=mp3`}
              download={`${base} - stems (mp3).zip`}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
        >
          All stems · MP3 320
        </DropdownMenuItem>
        <DropdownMenuItem
          render={
            <a
              href={`/api/jobs/${jobId}/zip?format=wav`}
              download={`${base} - stems (wav).zip`}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
        >
          All stems · WAV 24-bit
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
