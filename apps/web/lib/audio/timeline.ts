/** Pure time/gain math for the stem engine. No Web Audio types here so it is trivially testable. */

export type Loop = { start: number; end: number };

export const MIN_LOOP_S = 0.25;
export const CROSSFADE_S = 0.015;

export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * Playback position given the audio clock.
 * `anchorCtx` is the context time at which `anchorPos` was (or will be) heard.
 * Before the anchor (scheduling lead-in) the position holds at `anchorPos`.
 */
export function positionAt(
  ctxTime: number,
  anchorCtx: number,
  anchorPos: number,
  loop: Loop | null,
  duration: number,
): number {
  const raw = anchorPos + Math.max(0, ctxTime - anchorCtx);
  if (loop && raw >= loop.end) {
    const len = loop.end - loop.start;
    return loop.start + ((raw - loop.start) % len);
  }
  return Math.min(raw, duration);
}

/** True once a non-looping stream has played past its end. */
export function hasEnded(
  ctxTime: number,
  anchorCtx: number,
  anchorPos: number,
  loop: Loop | null,
  duration: number,
) {
  return !loop && anchorPos + Math.max(0, ctxTime - anchorCtx) >= duration;
}

/** Normalise a user-dragged region: ordered, inside the track, at least MIN_LOOP_S long. */
export function normalizeLoop(a: number, b: number, duration: number): Loop | null {
  const start = clamp(Math.min(a, b), 0, duration);
  const end = clamp(Math.max(a, b), 0, duration);
  if (end - start < MIN_LOOP_S) return null;
  return { start, end };
}

export type LaneMix = { id: string; volume: number; muted: boolean; soloed: boolean };

/**
 * Target gain per lane.
 * mix: solo wins over mute; with no solos, every un-muted lane plays.
 * ab : exactly one source is heard, regardless of mute/solo.
 */
export function effectiveGains(
  lanes: LaneMix[],
  mode: "mix" | "ab",
  abSource: string | null,
): Record<string, number> {
  const anySolo = lanes.some((l) => l.soloed);
  const out: Record<string, number> = {};
  for (const l of lanes) {
    const audible = mode === "ab" ? l.id === abSource : anySolo ? l.soloed && !l.muted : !l.muted;
    out[l.id] = audible ? l.volume : 0;
  }
  return out;
}

/** Visible time window for zoom: `zoom` ≥ 1 shows duration/zoom seconds, kept inside the track. */
export function viewWindow(
  duration: number,
  zoom: number,
  center: number,
): { start: number; end: number } {
  const span = duration / Math.max(1, zoom);
  const start = clamp(center - span / 2, 0, Math.max(0, duration - span));
  return { start, end: start + span };
}

export function formatTime(t: number, decimals = 1): string {
  const safe = Math.max(0, t);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  const whole = Math.floor(s);
  const frac =
    decimals > 0
      ? "." + String(Math.floor((s - whole) * 10 ** decimals)).padStart(decimals, "0")
      : "";
  return `${m}:${String(whole).padStart(2, "0")}${frac}`;
}

/** Reduce [min,max] peak pairs to `columns` pairs for the window [t0,t1] of a track of `duration` s. */
export function reducePeaks(
  peaks: ReadonlyArray<readonly [number, number]>,
  duration: number,
  t0: number,
  t1: number,
  columns: number,
): Array<[number, number]> {
  const n = peaks.length;
  const out: Array<[number, number]> = [];
  if (n === 0 || duration <= 0 || columns <= 0) return out;
  const perSec = n / duration;
  for (let c = 0; c < columns; c++) {
    const a = Math.floor((t0 + ((t1 - t0) * c) / columns) * perSec);
    const b = Math.max(a + 1, Math.ceil((t0 + ((t1 - t0) * (c + 1)) / columns) * perSec));
    let lo = 0;
    let hi = 0;
    for (let i = clamp(a, 0, n - 1); i < Math.min(b, n); i++) {
      const p = peaks[i]!;
      if (p[0] < lo) lo = p[0];
      if (p[1] > hi) hi = p[1];
    }
    out.push([lo, hi]);
  }
  return out;
}
