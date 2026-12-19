"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  STEM_COLORS,
  STEM_LABELS,
  compareKinds,
  type JobView,
  type StemKind,
} from "@stemcraft/shared";
import { FrameBus } from "@/lib/audio/frame-bus";
import { formatTime, viewWindow } from "@/lib/audio/timeline";
import { cutBufferToWav, downloadBlob } from "@/lib/audio/trim";
import { formatClock } from "@/lib/pipeline-stages";
import { cn } from "@/lib/utils";
import { LaneControls } from "./lane-controls";
import { ResultHeader } from "./result-header";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { Transport } from "./transport";
import { useScrub } from "./use-scrub";
import { useStemEngine } from "./use-stem-engine";
import { Waveform, type FrameState } from "./waveform";

const MAX_ZOOM = 16;
const kindOrder = (a: string, b: string) => compareKinds(a as StemKind, b as StemKind);
const colorOf = (k: string) => STEM_COLORS[k as StemKind] ?? "#94A3B8";
const labelOf = (k: string) => STEM_LABELS[k as StemKind] ?? k;

export function StemPlayer({ job }: { job: JobView }) {
  const { engine, snapshot, lanes, errors, retry } = useStemEngine(job, kindOrder);
  const [zoom, setZoom] = useState(1);
  const [shortcuts, setShortcuts] = useState(false);
  const [announce, setAnnounce] = useState("");

  const timeRef = useRef<HTMLSpanElement>(null);
  const seekRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const viewStart = useRef(0);
  const lastSecond = useRef(-1);
  const frame = useRef<FrameState>({
    pos: 0,
    viewStart: 0,
    viewEnd: 1,
    loop: null,
    loopEnabled: true,
    preview: null,
    duration: 0,
  });
  const engineRef = useRef(engine);
  engineRef.current = engine;

  // ---- frame loop: shared state is computed once per frame, then lanes draw ------------------
  const bus = useMemo(
    () =>
      new FrameBus(
        () => engineRef.current?.getSnapshot().playing ?? false,
        () => {
          const eng = engineRef.current;
          if (!eng) return;
          const pos = eng.tick();
          const snap = eng.getSnapshot();
          const dur = snap.duration;
          const span = dur / zoomRef.current;
          if (
            zoomRef.current > 1 &&
            (pos < viewStart.current + span * 0.03 || pos > viewStart.current + span * 0.95)
          ) {
            viewStart.current = viewWindow(dur, zoomRef.current, pos + span * 0.35).start; // page-turn follow
          }
          const w = viewWindow(dur, zoomRef.current, viewStart.current + span / 2);
          viewStart.current = w.start;
          const f = frame.current;
          f.pos = pos;
          f.viewStart = w.start;
          f.viewEnd = w.end;
          f.loop = snap.loop;
          f.loopEnabled = snap.loopEnabled;
          f.duration = dur;
          if (timeRef.current) timeRef.current.textContent = formatTime(pos);
          const sec = Math.floor(pos);
          if (sec !== lastSecond.current && seekRef.current) {
            lastSecond.current = sec;
            seekRef.current.setAttribute("aria-valuenow", String(sec));
            seekRef.current.setAttribute(
              "aria-valuetext",
              `${formatTime(pos, 0)} of ${formatTime(dur, 0)}`,
            );
          }
        },
      ),
    [],
  );
  useEffect(() => () => bus.dispose(), [bus]);
  const getState = useCallback(() => frame.current, []);
  const subscribe = useCallback((fn: () => void) => bus.subscribe(fn), [bus]);
  // any engine/zoom change → redraw once
  useEffect(() => bus.invalidate(), [bus, snapshot, zoom, lanes]);
  // keep the loop running while playing
  useEffect(() => {
    if (snapshot?.playing) bus.invalidate();
  }, [bus, snapshot?.playing]);

  const say = (msg: string) => setAnnounce(msg);

  // ---- actions -------------------------------------------------------------------------------
  const toggle = useCallback(async () => {
    if (!engine) return;
    await engine.toggle();
    say(engine.getSnapshot().playing ? "Playing" : "Paused");
  }, [engine]);

  const setZoomLevel = useCallback(
    (dir: 1 | -1) => {
      const next = Math.min(
        MAX_ZOOM,
        Math.max(1, dir === 1 ? zoomRef.current * 2 : zoomRef.current / 2),
      );
      const center = frame.current.pos;
      zoomRef.current = next;
      viewStart.current = viewWindow(frame.current.duration, next, center).start;
      setZoom(next);
      bus.invalidate();
      say(`Zoom ${next}×`);
    },
    [bus],
  );

  const setMode = useCallback(
    (m: "mix" | "ab") => {
      engine?.setMode(m);
      say(m === "ab" ? "A/B mode" : "Stems mode");
    },
    [engine],
  );

  const pickSource = useCallback(
    (kind: string) => {
      if (!engine) return;
      engine.setMode("ab");
      engine.setAbSource(kind);
      say(`Source: ${labelOf(kind)}`);
    },
    [engine],
  );

  const scrub = useScrub({
    getState,
    onSeek: (t) => engine?.seek(t),
    onLoop: (a, b) => {
      engine?.setLoop(a, b);
      say("Loop set");
    },
    setPreview: (p) => {
      frame.current.preview = p;
      bus.invalidate();
    },
  });

  // ---- keyboard ------------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!engine || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      const interactive =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el?.isContentEditable ||
        (el?.getAttribute("role") === "slider" && el !== seekRef.current);
      if (interactive) return;
      const onButton = tag === "BUTTON" || tag === "A";
      const snap = engine.getSnapshot();
      switch (e.key) {
        case " ":
          if (onButton) return; // let the focused control activate
          e.preventDefault();
          void toggle();
          return;
        case "ArrowLeft":
          e.preventDefault();
          engine.seekBy(e.shiftKey ? -1 : -5);
          return;
        case "ArrowRight":
          e.preventDefault();
          engine.seekBy(e.shiftKey ? 1 : 5);
          return;
        case "Home":
          e.preventDefault();
          engine.seek(0);
          return;
        case "End":
          e.preventDefault();
          engine.seek(snap.duration);
          return;
        case "l":
        case "L":
          if (snap.loop) {
            engine.setLoopEnabled(!snap.loopEnabled);
            say(snap.loopEnabled ? "Loop off" : "Loop on");
          }
          return;
        case "Escape":
          if (snap.loop) {
            engine.clearLoop();
            say("Loop cleared");
          }
          return;
        case "+":
        case "=":
          setZoomLevel(1);
          return;
        case "-":
        case "_":
          setZoomLevel(-1);
          return;
        case "a":
        case "A":
          setMode(snap.mode === "ab" ? "mix" : "ab");
          return;
        case "?":
          setShortcuts(true);
          return;
        default:
          if (/^[1-9]$/.test(e.key)) {
            const lane = lanes[Number(e.key) - 1];
            if (lane) pickSource(lane.kind);
          }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine, lanes, toggle, setZoomLevel, setMode, pickSource]);

  // wheel: shift/horizontal pans, ctrl/cmd zooms
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoomLevel(e.deltaY < 0 ? 1 : -1);
      } else if (zoomRef.current > 1 && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
        e.preventDefault();
        const f = frame.current;
        const span = f.viewEnd - f.viewStart;
        const delta = ((e.deltaX || e.deltaY) / el.clientWidth) * span;
        viewStart.current = viewWindow(
          f.duration,
          zoomRef.current,
          viewStart.current + span / 2 + delta,
        ).start;
        bus.invalidate();
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [bus, setZoomLevel]);

  if (!snapshot || !engine) return <PlayerSkeleton />;

  const laneSnap = (k: string) => snapshot.lanes.find((l) => l.id === k);
  const anyReady = snapshot.lanes.some((l) => l.status === "ready");
  const abLane = lanes.find((l) => l.kind === snapshot.abSource) ?? lanes[0];

  const selectionFor = (kind: string) => {
    const loop = snapshot.loop;
    const buf = engine.bufferOf(kind) as AudioBuffer | null;
    if (!loop || !buf || laneSnap(kind)?.status !== "ready") return undefined;
    const label = `${formatClock(loop.start)}–${formatClock(loop.end)}`;
    return {
      label,
      onDownload: () =>
        downloadBlob(
          cutBufferToWav(buf, loop.start, loop.end),
          `${job.filename.replace(/\.[^.]+$/, "")} - ${labelOf(kind)} (${Math.round(loop.start)}s-${Math.round(loop.end)}s).wav`,
        ),
    };
  };

  const controls = (l: (typeof lanes)[number], compact = false) => (
    <LaneControls
      label={labelOf(l.kind)}
      color={colorOf(l.kind)}
      lane={laneSnap(l.kind)}
      downloads={l.downloads}
      filename={job.filename.replace(/\.[^.]+$/, "")}
      selection={selectionFor(l.kind)}
      error={errors[l.kind]}
      compact={compact}
      onMute={(v) => engine.setMuted(l.kind, v)}
      onSolo={(v) => engine.setSoloed(l.kind, v)}
      onVolume={(v) => engine.setVolume(l.kind, v)}
      onRetry={() => retry(l.kind)}
    />
  );

  return (
    <div className="space-y-6 pb-32" data-testid="stem-player">
      <ResultHeader job={job} />

      <div
        ref={surface}
        className="overflow-hidden rounded-2xl border border-border bg-surface-1"
        data-mode={snapshot.mode}
      >
        {snapshot.mode === "mix" ? (
          <ul aria-label="Stems" className="divide-y divide-border">
            {lanes.map((l) => (
              <li
                key={l.kind}
                data-testid={`lane-${l.kind}`}
                className="grid gap-3 p-3 sm:grid-cols-[220px_1fr] sm:items-center sm:p-4"
              >
                {controls(l)}
                <div
                  {...scrub}
                  role="presentation"
                  className="cursor-crosshair overflow-hidden rounded-lg bg-background/60"
                >
                  <Waveform
                    peaks={l.peaks}
                    color={colorOf(l.kind)}
                    height={72}
                    getState={getState}
                    subscribe={subscribe}
                    loading={laneSnap(l.kind)?.status === "loading"}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-3 p-3 sm:p-4" data-testid="ab-view">
            <div role="radiogroup" aria-label="A/B source" className="flex flex-wrap gap-2">
              {lanes.map((l, i) => {
                const active = l.kind === snapshot.abSource;
                return (
                  <button
                    key={l.kind}
                    role="radio"
                    aria-checked={active}
                    type="button"
                    onClick={() => pickSource(l.kind)}
                    className={cn(
                      "inline-flex min-h-10 items-center gap-2 rounded-[10px] border px-3 text-sm transition-colors",
                      active
                        ? "border-transparent bg-surface-2 text-foreground"
                        : "border-border text-text-dim hover:text-foreground",
                    )}
                    style={active ? { boxShadow: `inset 0 -2px 0 ${colorOf(l.kind)}` } : undefined}
                  >
                    <kbd className="font-mono text-[11px] text-text-dim">{i + 1}</kbd>
                    {labelOf(l.kind)}
                  </button>
                );
              })}
            </div>
            {abLane ? (
              <>
                <div
                  {...scrub}
                  role="presentation"
                  className="cursor-crosshair overflow-hidden rounded-lg bg-background/60"
                >
                  <Waveform
                    peaks={abLane.peaks}
                    color={colorOf(abLane.kind)}
                    height={200}
                    getState={getState}
                    subscribe={subscribe}
                    loading={laneSnap(abLane.kind)?.status === "loading"}
                  />
                </div>
                {controls(abLane, true)}
              </>
            ) : null}
          </div>
        )}
        {/* keyboard-accessible seek handle for assistive tech */}
        <div
          ref={seekRef}
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(snapshot.duration)}
          aria-valuenow={0}
          aria-valuetext="0:00 of 0:00"
          className="sr-only focus:not-sr-only focus:block focus:px-4 focus:py-2 focus:text-xs focus:text-text-dim"
        >
          Seek with ← → keys
        </div>
      </div>

      <p className="text-center text-xs text-text-dim">
        Click a waveform to seek · drag to loop · press <kbd className="font-mono">?</kbd> for
        shortcuts
      </p>

      <div aria-live="polite" className="sr-only" data-testid="announcer">
        {announce}
      </div>

      <Transport
        snapshot={snapshot}
        timeRef={timeRef}
        anyReady={anyReady}
        zoom={zoom}
        onToggle={toggle}
        onSeekBy={(d) => engine.seekBy(d)}
        onLoopEnabled={(v) => {
          engine.setLoopEnabled(v);
          say(v ? "Loop on" : "Loop off");
        }}
        onClearLoop={() => {
          engine.clearLoop();
          say("Loop cleared");
        }}
        onZoom={setZoomLevel}
        onMode={setMode}
        onMaster={(v) => engine.setMasterVolume(v)}
        onShortcuts={() => setShortcuts(true)}
      />
      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </div>
  );
}

function PlayerSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading player">
      <div className="h-24 animate-pulse rounded-2xl bg-surface-1" />
      <div className="h-64 animate-pulse rounded-2xl bg-surface-1" />
    </div>
  );
}
