"use client";

import { Download, Loader2, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import type { LaneSnapshot } from "@/lib/audio/engine";

export function LaneControls({
  label,
  color,
  lane,
  downloads,
  filename,
  selection,
  error,
  onMute,
  onSolo,
  onVolume,
  onRetry,
  compact,
}: {
  label: string;
  color: string;
  lane: LaneSnapshot | undefined;
  downloads: Array<{ format: "mp3" | "wav"; url: string }>;
  filename: string;
  /** Loop region, if one is set: offers a cut of just that part. */
  selection?: { label: string; onDownload: () => void };
  error?: string;
  onMute: (v: boolean) => void;
  onSolo: (v: boolean) => void;
  onVolume: (v: number) => void;
  onRetry: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-3",
        compact ? "flex-wrap" : "sm:flex-col sm:items-stretch sm:gap-2",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="size-2.5 shrink-0 rounded-full"
          style={{ background: color }}
          aria-hidden
        />
        <span className="truncate text-sm font-medium">{label}</span>
        {lane?.status === "loading" ? (
          <Loader2
            className="size-3.5 shrink-0 animate-spin text-text-dim"
            aria-label={`Loading ${label}`}
          />
        ) : null}
        {lane?.status === "error" ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Retry loading ${label}`}
            title={error}
            onClick={onRetry}
          >
            <RotateCcw />
          </Button>
        ) : null}
      </div>
      <div className="flex items-center gap-1.5">
        <Toggle
          size="sm"
          variant="outline"
          aria-label={`Solo ${label}`}
          title="Solo"
          pressed={lane?.soloed ?? false}
          onPressedChange={onSolo}
          className="w-8 data-[pressed]:border-stem-other data-[pressed]:bg-accent-gradient data-[pressed]:text-white"
        >
          S
        </Toggle>
        <Toggle
          size="sm"
          variant="outline"
          aria-label={`Mute ${label}`}
          title="Mute"
          pressed={lane?.muted ?? false}
          onPressedChange={onMute}
          className="w-8 data-[pressed]:border-danger data-[pressed]:bg-danger/20 data-[pressed]:text-danger"
        >
          M
        </Toggle>
        <Slider
          aria-label={`${label} volume`}
          className={compact ? "w-40" : "w-24 sm:w-full"}
          min={0}
          max={100}
          step={5}
          value={[Math.round((lane?.volume ?? 1) * 100)]}
          onValueChange={(v) => onVolume((Array.isArray(v) ? v[0]! : v) / 100)}
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Download ${label}`}
            className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
          >
            <Download />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {downloads.map((d) => (
              <DropdownMenuItem
                key={d.format}
                render={
                  <a
                    href={d.url}
                    download={`${filename} - ${label}.${d.format}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                {d.format === "mp3" ? "MP3 320" : "WAV 24-bit"}
              </DropdownMenuItem>
            ))}
            {selection ? (
              <DropdownMenuItem onClick={selection.onDownload}>
                Selection {selection.label} · WAV
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
