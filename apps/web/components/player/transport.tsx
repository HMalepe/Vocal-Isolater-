"use client";

import {
  Keyboard,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { formatTime } from "@/lib/audio/timeline";
import type { Mode, Snapshot } from "@/lib/audio/engine";

export function Transport({
  snapshot,
  timeRef,
  onToggle,
  onSeekBy,
  onLoopEnabled,
  onClearLoop,
  onZoom,
  zoom,
  onMode,
  onMaster,
  onShortcuts,
  anyReady,
}: {
  snapshot: Snapshot;
  timeRef: RefObject<HTMLSpanElement | null>;
  onToggle: () => void;
  onSeekBy: (d: number) => void;
  onLoopEnabled: (v: boolean) => void;
  onClearLoop: () => void;
  onZoom: (dir: 1 | -1) => void;
  zoom: number;
  onMode: (m: Mode) => void;
  onMaster: (v: number) => void;
  onShortcuts: () => void;
  anyReady: boolean;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Transport"
      className="glass fixed inset-x-0 bottom-0 z-30 border-t border-border pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back 5 seconds"
            onClick={() => onSeekBy(-5)}
            disabled={!anyReady}
          >
            <SkipBack />
          </Button>
          <Button
            size="icon-lg"
            aria-label={snapshot.playing ? "Pause" : "Play"}
            onClick={onToggle}
            disabled={!anyReady}
            className="rounded-full"
          >
            {snapshot.playing ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Forward 5 seconds"
            onClick={() => onSeekBy(5)}
            disabled={!anyReady}
          >
            <SkipForward />
          </Button>
        </div>

        <p className="font-mono text-sm tabular-nums" aria-label="Position">
          <span ref={timeRef} data-testid="timecode">
            0:00.0
          </span>
          <span className="text-text-dim"> / {formatTime(snapshot.duration)}</span>
        </p>

        <div className="flex items-center gap-1">
          <Toggle
            variant="outline"
            size="sm"
            aria-label="Loop"
            title="Loop (L)"
            pressed={snapshot.loop !== null && snapshot.loopEnabled}
            onPressedChange={onLoopEnabled}
            disabled={snapshot.loop === null}
          >
            <Repeat />
          </Toggle>
          {snapshot.loop ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear loop region"
              onClick={onClearLoop}
            >
              <X />
            </Button>
          ) : (
            <span className="hidden text-xs text-text-dim lg:inline">Drag a waveform to loop</span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-3">
          <Segmented
            label="View mode"
            value={snapshot.mode}
            onChange={onMode}
            options={[
              { value: "mix", label: "Stems" },
              { value: "ab", label: "A/B" },
            ]}
          />
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom out"
              onClick={() => onZoom(-1)}
              disabled={zoom <= 1}
            >
              <ZoomOut />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom in"
              onClick={() => onZoom(1)}
              disabled={zoom >= 16}
            >
              <ZoomIn />
            </Button>
          </div>
          <div className="hidden w-32 items-center gap-2 md:flex">
            <Volume2 className="size-4 shrink-0 text-text-dim" aria-hidden />
            <Slider
              aria-label="Master volume"
              className="w-full"
              min={0}
              max={100}
              step={5}
              value={[Math.round(snapshot.masterVolume * 100)]}
              onValueChange={(v) => onMaster((Array.isArray(v) ? v[0]! : v) / 100)}
            />
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Keyboard shortcuts"
            onClick={onShortcuts}
          >
            <Keyboard />
          </Button>
        </div>
      </div>
    </div>
  );
}
