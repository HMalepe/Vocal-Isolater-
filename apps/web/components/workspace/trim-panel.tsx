"use client";

import { Scissors } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { formatClock } from "@/lib/pipeline-stages";

export type Trim = { on: boolean; start: number; end: number };

const STEP_S = 0.5;

/** Optional cut of the track before it is uploaded: off = the whole file is isolated. */
export function TrimPanel({
  duration,
  value,
  onChange,
  disabled,
}: {
  duration: number;
  value: Trim;
  onChange: (t: Trim) => void;
  disabled?: boolean;
}) {
  const kept = Math.max(0, value.end - value.start);
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface-1 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <Scissors className="size-4 text-text-dim" aria-hidden />
          <div>
            <p className="text-sm font-medium">Trim before isolating</p>
            <p className="text-xs text-text-dim">
              {value.on ? "Only the part you select is uploaded." : "Off: the whole track is used."}
            </p>
          </div>
        </div>
        <Switch
          checked={value.on}
          onCheckedChange={(on) => onChange({ ...value, on })}
          disabled={disabled}
          aria-label="Trim before isolating"
        />
      </div>
      {value.on ? (
        <div className="space-y-2">
          <Slider
            aria-label="Trim range"
            min={0}
            max={Math.floor(duration * 2) / 2}
            step={STEP_S}
            minStepsBetweenValues={2}
            disabled={disabled}
            value={[value.start, value.end]}
            onValueChange={(v) => {
              if (Array.isArray(v) && v.length === 2)
                onChange({ ...value, start: v[0]!, end: v[1]! });
            }}
          />
          <p className="flex justify-between text-xs text-text-dim" data-timecode>
            <span>Start {formatClock(value.start)}</span>
            <span>{formatClock(kept)} selected</span>
            <span>End {formatClock(value.end)}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}
