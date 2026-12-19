"use client";

import { useRef, type PointerEvent } from "react";
import type { FrameState } from "./waveform";

const DRAG_PX = 4;
const EDGE_PX = 8;

/**
 * Pointer handling for a waveform area: click = seek, drag = new loop region,
 * drag a loop edge = resize it.
 */
export function useScrub({
  getState,
  onSeek,
  onLoop,
  setPreview,
}: {
  getState: () => FrameState;
  onSeek: (t: number) => void;
  onLoop: (a: number, b: number) => void;
  setPreview: (p: { start: number; end: number } | null) => void;
}) {
  const drag = useRef<{ x0: number; t0: number; fixed: number | null; moved: boolean } | null>(
    null,
  );

  const timeAt = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const st = getState();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    return {
      t: st.viewStart + f * (st.viewEnd - st.viewStart),
      x: e.clientX - r.left,
      width: r.width,
    };
  };

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const { t, x, width } = timeAt(e);
      const st = getState();
      const pxPerS = width / (st.viewEnd - st.viewStart);
      let fixed: number | null = null;
      if (st.loop && st.loopEnabled) {
        if (Math.abs(t - st.loop.start) * pxPerS < EDGE_PX) fixed = st.loop.end;
        else if (Math.abs(t - st.loop.end) * pxPerS < EDGE_PX) fixed = st.loop.start;
      }
      drag.current = { x0: x, t0: t, fixed, moved: false };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d) return;
      const { t, x } = timeAt(e);
      if (!d.moved && Math.abs(x - d.x0) < DRAG_PX) return;
      d.moved = true;
      const anchor = d.fixed ?? d.t0;
      setPreview({ start: Math.min(anchor, t), end: Math.max(anchor, t) });
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      const { t } = timeAt(e);
      setPreview(null);
      if (d.moved) onLoop(d.fixed ?? d.t0, t);
      else onSeek(t);
    },
    onPointerCancel() {
      drag.current = null;
      setPreview(null);
    },
  };
}
