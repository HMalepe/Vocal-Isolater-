"use client";

import { Music2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/client/validate-file";
import { formatClock } from "@/lib/pipeline-stages";

export function FileCard({
  file,
  duration,
  bars,
  onRemove,
  disabled,
}: {
  file: File;
  duration: number | null;
  bars: number[] | null;
  onRemove: () => void;
  disabled?: boolean;
}) {
  return (
    <div
      data-testid="file-card"
      className="flex items-center gap-4 rounded-2xl border border-border bg-surface-1 p-4"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-stem-vocals">
        <Music2 className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={file.name}>
          {file.name}
        </p>
        <p className="text-sm text-text-dim">
          <span data-timecode>{duration ? formatClock(duration) : "—:——"}</span> ·{" "}
          {formatBytes(file.size)}
        </p>
        {bars ? (
          <svg
            viewBox={`0 0 ${bars.length * 4} 32`}
            className="mt-2 h-8 w-full"
            preserveAspectRatio="none"
            aria-hidden
          >
            <defs>
              <linearGradient
                id="fc-grad"
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2={bars.length * 4}
                y1="0"
                y2="0"
              >
                <stop offset="0" stopColor="#8B5CF6" />
                <stop offset="1" stopColor="#22D3EE" />
              </linearGradient>
            </defs>
            {bars.map((v, i) => {
              const h = Math.max(2, v * 30);
              return (
                <rect
                  key={i}
                  x={i * 4}
                  y={16 - h / 2}
                  width="2.4"
                  height={h}
                  rx="1.2"
                  fill="url(#fc-grad)"
                />
              );
            })}
          </svg>
        ) : null}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Remove file"
        onClick={onRemove}
        disabled={disabled}
      >
        <X />
      </Button>
    </div>
  );
}
