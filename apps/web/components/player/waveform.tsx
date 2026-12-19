"use client";

import { useEffect, useRef } from "react";
import { reducePeaks, type Loop } from "@/lib/audio/timeline";
import type { Peaks } from "./use-stem-engine";

export type FrameState = {
  pos: number;
  viewStart: number;
  viewEnd: number;
  loop: Loop | null;
  loopEnabled: boolean;
  preview: Loop | null;
  duration: number;
};

/** Canvas waveform from precomputed min/max peaks. DPR-aware; redraws only when told to. */
export function Waveform({
  peaks,
  color,
  height,
  getState,
  subscribe,
  loading,
}: {
  peaks: Peaks | null;
  color: string;
  height: number;
  getState: () => FrameState;
  subscribe: (fn: () => void) => () => void;
  loading?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = useRef(1);

  useEffect(() => {
    let max = 0.01;
    for (const [lo, hi] of peaks ?? []) max = Math.max(max, Math.abs(lo), Math.abs(hi));
    scale.current = 0.92 / max;
  }, [peaks]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const st = getState();
      const span = st.viewEnd - st.viewStart;
      if (span <= 0 || st.duration <= 0) return;
      const mid = h / 2;
      const toX = (t: number) => ((t - st.viewStart) / span) * w;

      // loop region (behind the waveform)
      const region = st.preview ?? (st.loop && st.loopEnabled ? st.loop : null);
      if (region) {
        const x0 = toX(region.start);
        const x1 = toX(region.end);
        ctx.fillStyle = st.preview ? "rgba(34,211,238,0.14)" : "rgba(139,92,246,0.16)";
        ctx.fillRect(x0, 0, x1 - x0, h);
        ctx.fillStyle = st.preview ? "#22D3EE" : "#8B5CF6";
        ctx.fillRect(x0 - 1, 0, 2, h);
        ctx.fillRect(x1 - 1, 0, 2, h);
      }

      if (peaks && peaks.length) {
        const cols = Math.max(1, Math.floor(w / 3));
        const bars = reducePeaks(peaks, st.duration, st.viewStart, st.viewEnd, cols);
        const colW = w / cols;
        const drawBars = (fill: string | CanvasGradient) => {
          ctx.fillStyle = fill;
          bars.forEach(([lo, hi], i) => {
            const top = mid - Math.max(1, hi * scale.current * mid);
            const bottom = mid - Math.min(-1, lo * scale.current * mid);
            ctx.fillRect(i * colW, top, Math.max(1, colW - 1), bottom - top);
          });
        };
        drawBars(color + "88");
        // played portion: bright, with a gradient toward the accent
        const px = Math.min(w, Math.max(0, toX(st.pos)));
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, px, h);
        ctx.clip();
        const g = ctx.createLinearGradient(0, 0, Math.max(1, px), 0);
        g.addColorStop(0, color);
        g.addColorStop(1, "#22D3EE");
        drawBars(g);
        ctx.restore();
      } else {
        // skeleton line while peaks load
        ctx.fillStyle = color + "33";
        ctx.fillRect(0, mid - 1, w, 2);
      }

      // playhead
      const x = toX(st.pos);
      if (x >= -2 && x <= w + 2) {
        ctx.fillStyle = "#EDEFF5";
        ctx.fillRect(x - 1, 0, 2, h);
      }
    };

    const ro = new ResizeObserver(draw);
    ro.observe(el);
    const unsub = subscribe(draw);
    draw();
    return () => {
      ro.disconnect();
      unsub();
    };
  }, [peaks, color, getState, subscribe]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-loading={loading || undefined}
      className="block w-full touch-none"
      style={{ height }}
    />
  );
}
