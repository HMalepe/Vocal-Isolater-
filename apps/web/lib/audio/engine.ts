import {
  CROSSFADE_S,
  clamp,
  effectiveGains,
  hasEnded,
  normalizeLoop,
  positionAt,
  type Loop,
  type LaneMix,
} from "./timeline";

/** The subset of Web Audio the engine needs — lets tests inject a fake clock/context. */
export interface ParamLike {
  value: number;
  cancelScheduledValues(t: number): unknown;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
}
export interface GainLike {
  gain: ParamLike;
  connect(dest: unknown): unknown;
  disconnect(): void;
}
export interface SourceLike {
  buffer: unknown;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  connect(dest: unknown): unknown;
  start(when?: number, offset?: number): void;
  stop(when?: number): void;
  disconnect(): void;
}
export interface BufferLike {
  duration: number;
}
export interface ContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  createGain(): GainLike;
  createBufferSource(): SourceLike;
  resume(): Promise<void>;
  decodeAudioData(data: ArrayBuffer): Promise<BufferLike>;
  close?(): Promise<void>;
}

export type LaneStatus = "loading" | "ready" | "error";
export type Mode = "mix" | "ab";

type Lane = LaneMix & {
  gain: GainLike;
  buffer: BufferLike | null;
  status: LaneStatus;
  source: SourceLike | null;
};

export type LaneSnapshot = {
  id: string;
  status: LaneStatus;
  volume: number;
  muted: boolean;
  soloed: boolean;
};
export type Snapshot = {
  lanes: LaneSnapshot[];
  playing: boolean;
  mode: Mode;
  abSource: string | null;
  loop: Loop | null;
  loopEnabled: boolean;
  duration: number;
  masterVolume: number;
  ended: boolean;
};

/** Context-time lead so every lane's source starts on the same sample-aligned instant. */
export const START_LEAD_S = 0.05;

/**
 * Sample-accurate multi-stem player. The audio clock (ctx.currentTime) is the single source of
 * truth: position is *derived* from an anchor (ctxTime, trackPosition), never integrated, so lanes
 * cannot drift apart. Every source is started with the same `when` and `offset`.
 */
export class StemEngine {
  private lanes = new Map<string, Lane>();
  private master: GainLike;
  private playing = false;
  private anchorCtx = 0;
  private anchorPos = 0;
  private loop: Loop | null = null;
  private loopEnabled = true;
  private mode: Mode = "mix";
  private abSource: string | null = null;
  private declaredDuration: number;
  private masterVolume = 1;
  private ended = false;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot | null = null;

  constructor(
    private ctx: ContextLike,
    declaredDuration = 0,
  ) {
    this.declaredDuration = declaredDuration;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
  }

  // ---- lanes -------------------------------------------------------------------------------
  addLane(id: string, opts: { muted?: boolean; volume?: number } = {}): void {
    if (this.lanes.has(id)) return;
    const gain = this.ctx.createGain();
    gain.connect(this.master);
    this.lanes.set(id, {
      id,
      gain,
      buffer: null,
      status: "loading",
      source: null,
      volume: opts.volume ?? 1,
      muted: opts.muted ?? false,
      soloed: false,
    });
    if (this.abSource === null) this.abSource = id;
    this.applyGains(false);
    this.emit();
  }

  /** Decode and attach audio for a lane. Safe to call while playing: the lane joins in sync. */
  async load(id: string, data: ArrayBuffer): Promise<void> {
    const lane = this.lane(id);
    try {
      this.setBuffer(id, await this.ctx.decodeAudioData(data));
    } catch (e) {
      lane.status = "error";
      this.emit();
      throw e;
    }
  }

  setBuffer(id: string, buffer: BufferLike): void {
    const lane = this.lane(id);
    lane.buffer = buffer;
    lane.status = "ready";
    if (this.playing) this.startLane(lane, this.ctx.currentTime + START_LEAD_S);
    this.emit();
  }

  /** The decoded audio of a lane (for client-side cutting), or null while it is still loading. */
  bufferOf(id: string): BufferLike | null {
    return this.lane(id).buffer;
  }

  markError(id: string): void {
    this.lane(id).status = "error";
    this.emit();
  }

  retry(id: string): void {
    const lane = this.lane(id);
    lane.status = "loading";
    this.emit();
  }

  // ---- transport ---------------------------------------------------------------------------
  /** Must be called from a user gesture on iOS Safari. */
  async unlock(): Promise<void> {
    // iOS routes Web Audio through the ringer channel (silent switch = no sound) unless the page
    // declares a "playback" audio session. Safari 16.4+ supports this; elsewhere it's a no-op.
    const session = (globalThis.navigator as { audioSession?: { type: string } } | undefined)
      ?.audioSession;
    if (session) session.type = "playback";
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  async play(): Promise<void> {
    if (this.playing) return;
    await this.unlock();
    const dur = this.duration;
    if (this.ended || this.anchorPos >= dur - 0.01)
      this.anchorPos = this.activeLoop ? this.activeLoop.start : 0;
    this.ended = false;
    this.playing = true;
    this.startAll();
    this.emit();
  }

  pause(): void {
    if (!this.playing) return;
    const pos = this.getPosition();
    this.stopAll();
    this.playing = false;
    this.anchorPos = pos;
    this.emit();
  }

  toggle(): Promise<void> | void {
    return this.playing ? this.pause() : this.play();
  }

  seek(t: number): void {
    const pos = clamp(t, 0, this.duration);
    this.ended = false;
    this.anchorPos = pos;
    if (this.playing) {
      this.stopAll();
      this.startAll();
    }
    this.emit();
  }

  seekBy(delta: number): void {
    this.seek(this.getPosition() + delta);
  }

  /** Current track position in seconds (derived from the audio clock). */
  getPosition(): number {
    if (!this.playing) return this.anchorPos;
    return positionAt(
      this.ctx.currentTime,
      this.anchorCtx,
      this.anchorPos,
      this.activeLoop,
      this.duration,
    );
  }

  /** Call once per animation frame: detects end-of-track and returns the position. */
  tick(): number {
    if (
      this.playing &&
      hasEnded(this.ctx.currentTime, this.anchorCtx, this.anchorPos, this.activeLoop, this.duration)
    ) {
      this.stopAll();
      this.playing = false;
      this.anchorPos = this.duration;
      this.ended = true;
      this.emit();
    }
    return this.getPosition();
  }

  // ---- loop --------------------------------------------------------------------------------
  setLoop(a: number, b: number): void {
    const loop = normalizeLoop(a, b, this.duration);
    this.reanchor(() => {
      this.loop = loop;
      if (loop) this.loopEnabled = true;
    });
  }

  clearLoop(): void {
    this.reanchor(() => (this.loop = null));
  }

  setLoopEnabled(on: boolean): void {
    this.reanchor(() => (this.loopEnabled = on));
  }

  private get activeLoop(): Loop | null {
    return this.loop && this.loopEnabled ? this.loop : null;
  }

  // ---- mixing ------------------------------------------------------------------------------
  setVolume(id: string, v: number): void {
    this.lane(id).volume = clamp(v, 0, 1);
    this.applyGains();
  }
  setMuted(id: string, m: boolean): void {
    this.lane(id).muted = m;
    this.applyGains();
  }
  setSoloed(id: string, s: boolean): void {
    this.lane(id).soloed = s;
    this.applyGains();
  }
  setMode(mode: Mode): void {
    this.mode = mode;
    this.applyGains();
  }
  /** A/B: switch the audible source instantly at the same position (15 ms crossfade, no click). */
  setAbSource(id: string): void {
    this.lane(id);
    this.abSource = id;
    this.applyGains();
  }
  setMasterVolume(v: number): void {
    this.masterVolume = clamp(v, 0, 1);
    this.ramp(this.master, this.masterVolume);
    this.emit();
  }

  // ---- state -------------------------------------------------------------------------------
  get duration(): number {
    let max = 0;
    for (const l of this.lanes.values()) if (l.buffer) max = Math.max(max, l.buffer.duration);
    return max || this.declaredDuration;
  }

  getSnapshot = (): Snapshot => {
    if (!this.snapshot) {
      this.snapshot = {
        lanes: [...this.lanes.values()].map((l) => ({
          id: l.id,
          status: l.status,
          volume: l.volume,
          muted: l.muted,
          soloed: l.soloed,
        })),
        playing: this.playing,
        mode: this.mode,
        abSource: this.abSource,
        loop: this.loop,
        loopEnabled: this.loopEnabled,
        duration: this.duration,
        masterVolume: this.masterVolume,
        ended: this.ended,
      };
    }
    return this.snapshot;
  };

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  dispose(): void {
    this.stopAll();
    this.playing = false;
    for (const l of this.lanes.values()) l.gain.disconnect();
    this.master.disconnect();
    this.listeners.clear();
    void this.ctx.close?.();
  }

  // ---- internals ---------------------------------------------------------------------------
  private lane(id: string): Lane {
    const l = this.lanes.get(id);
    if (!l) throw new Error(`unknown lane ${id}`);
    return l;
  }

  private emit(): void {
    this.snapshot = null;
    this.listeners.forEach((fn) => fn());
  }

  private ramp(node: GainLike, target: number): void {
    const now = this.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
    node.gain.linearRampToValueAtTime(target, now + CROSSFADE_S);
  }

  private applyGains(notify = true): void {
    const targets = effectiveGains([...this.lanes.values()], this.mode, this.abSource);
    for (const l of this.lanes.values()) this.ramp(l.gain, targets[l.id] ?? 0);
    if (notify) this.emit();
  }

  /** Change loop state while keeping playback seamless: re-anchor at the current position. */
  private reanchor(mutate: () => void): void {
    const pos = this.getPosition();
    mutate();
    this.anchorPos = clamp(pos, 0, this.duration);
    if (this.playing) {
      this.stopAll();
      this.startAll();
    }
    this.emit();
  }

  private startAll(): void {
    // Web Audio wraps a looping source that starts past loopEnd straight to loopStart; mirror that.
    const loop = this.activeLoop;
    if (loop && this.anchorPos >= loop.end) this.anchorPos = loop.start;
    const when = this.ctx.currentTime + START_LEAD_S;
    this.anchorCtx = when;
    for (const l of this.lanes.values()) if (l.buffer) this.startLane(l, when, this.anchorPos);
  }

  /** Start one lane so that it is heard at track position `pos` at context time `when`. */
  private startLane(lane: Lane, when: number, pos?: number): void {
    if (!lane.buffer) return;
    lane.source?.stop();
    lane.source?.disconnect();
    const src = this.ctx.createBufferSource();
    src.buffer = lane.buffer;
    const loop = this.activeLoop;
    if (loop) {
      src.loop = true;
      src.loopStart = loop.start;
      src.loopEnd = loop.end;
    }
    src.connect(lane.gain);
    const offset = pos ?? positionAt(when, this.anchorCtx, this.anchorPos, loop, this.duration);
    src.start(when, clamp(offset, 0, lane.buffer.duration));
    lane.source = src;
  }

  private stopAll(): void {
    for (const l of this.lanes.values()) {
      if (l.source) {
        try {
          l.source.stop();
        } catch {
          /* already stopped */
        }
        l.source.disconnect();
        l.source = null;
      }
    }
  }
}
