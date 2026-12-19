import { describe, expect, it, vi } from "vitest";
import {
  StemEngine,
  START_LEAD_S,
  type BufferLike,
  type ContextLike,
  type GainLike,
  type ParamLike,
  type SourceLike,
} from "./engine";
import {
  effectiveGains,
  formatTime,
  normalizeLoop,
  positionAt,
  reducePeaks,
  viewWindow,
} from "./timeline";

// ---- fakes: a context whose clock only moves when the test says so -----------------------------
class FakeParam implements ParamLike {
  value = 1;
  events: Array<[string, number, number]> = [];
  cancelScheduledValues(t: number) {
    this.events.push(["cancel", 0, t]);
  }
  setValueAtTime(v: number, t: number) {
    this.events.push(["set", v, t]);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(["ramp", v, t]);
    this.value = v;
  }
}
class FakeGain implements GainLike {
  gain = new FakeParam();
  connect() {}
  disconnect() {}
}
class FakeSource implements SourceLike {
  buffer: unknown = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started: Array<{ when?: number; offset?: number }> = [];
  stopped = 0;
  connect() {}
  disconnect() {}
  start(when?: number, offset?: number) {
    this.started.push({ when, offset });
  }
  stop() {
    this.stopped++;
  }
}
class FakeCtx implements ContextLike {
  currentTime = 0;
  state = "suspended";
  destination = {};
  sources: FakeSource[] = [];
  resumed = 0;
  createGain() {
    return new FakeGain();
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  async resume() {
    this.resumed++;
    this.state = "running";
  }
  async decodeAudioData(): Promise<BufferLike> {
    return { duration: 200 };
  }
  advance(s: number) {
    this.currentTime += s;
  }
}

const buf = (duration = 200): BufferLike => ({ duration });
async function rig(ids = ["vocals", "instrumental", "drums"], duration = 200) {
  const ctx = new FakeCtx();
  const e = new StemEngine(ctx, duration);
  ids.forEach((id) => e.addLane(id));
  ids.forEach((id) => e.setBuffer(id, buf(duration)));
  return { ctx, e };
}
const lastStarts = (ctx: FakeCtx, n: number) => ctx.sources.slice(-n).map((s) => s.started.at(-1)!);

describe("timeline math", () => {
  it("derives position from the clock and wraps inside a loop", () => {
    expect(positionAt(10, 10, 5, null, 200)).toBe(5);
    expect(positionAt(12.5, 10, 5, null, 200)).toBe(7.5);
    expect(positionAt(9, 10, 5, null, 200)).toBe(5); // lead-in holds position
    // loop 20–30, started at 25: reaches 30 after 5s, then wraps to 20
    expect(positionAt(15, 10, 25, { start: 20, end: 30 }, 200)).toBe(20);
    expect(positionAt(17, 10, 25, { start: 20, end: 30 }, 200)).toBe(22);
    expect(positionAt(1000, 0, 0, null, 200)).toBe(200); // clamped
  });
  it("normalises dragged loops", () => {
    expect(normalizeLoop(30, 20, 200)).toEqual({ start: 20, end: 30 });
    expect(normalizeLoop(20, 20.1, 200)).toBeNull();
    expect(normalizeLoop(-5, 300, 200)).toEqual({ start: 0, end: 200 });
  });
  it("solo beats mute; ab plays exactly one source", () => {
    const lanes = [
      { id: "a", volume: 1, muted: false, soloed: false },
      { id: "b", volume: 0.5, muted: false, soloed: true },
      { id: "c", volume: 1, muted: true, soloed: true },
    ];
    expect(effectiveGains(lanes, "mix", null)).toEqual({ a: 0, b: 0.5, c: 0 });
    expect(effectiveGains(lanes, "ab", "a")).toEqual({ a: 1, b: 0, c: 0 });
    expect(
      effectiveGains(
        lanes.map((l) => ({ ...l, soloed: false, muted: false })),
        "mix",
        null,
      ),
    ).toEqual({ a: 1, b: 0.5, c: 1 });
  });
  it("zoom window stays inside the track", () => {
    expect(viewWindow(100, 4, 2)).toEqual({ start: 0, end: 25 });
    expect(viewWindow(100, 4, 99)).toEqual({ start: 75, end: 100 });
    expect(viewWindow(100, 1, 50)).toEqual({ start: 0, end: 100 });
  });
  it("formats time codes", () => {
    expect(formatTime(75.34)).toBe("1:15.3");
    expect(formatTime(5, 0)).toBe("0:05");
  });
  it("reduces peaks to columns keeping extremes", () => {
    const peaks: Array<[number, number]> = Array.from({ length: 100 }, (_, i) => [
      i === 40 ? -0.9 : -0.1,
      i === 41 ? 0.8 : 0.1,
    ]);
    const cols = reducePeaks(peaks, 10, 0, 10, 10);
    expect(cols).toHaveLength(10);
    expect(cols[4]![0]).toBe(-0.9);
    expect(cols[4]![1]).toBe(0.8);
  });
});

describe("StemEngine sync", () => {
  it("starts every lane with the identical when + offset", async () => {
    const { ctx, e } = await rig();
    ctx.advance(3);
    e.seek(42);
    await e.play();
    const starts = lastStarts(ctx, 3);
    expect(new Set(starts.map((s) => `${s.when}|${s.offset}`)).size).toBe(1);
    expect(starts[0]!.offset).toBe(42);
    expect(starts[0]!.when).toBeCloseTo(3 + START_LEAD_S);
    expect(ctx.resumed).toBe(1); // iOS unlock inside the play gesture
  });

  it("seeking while playing restarts all lanes together at the new offset", async () => {
    const { ctx, e } = await rig();
    await e.play();
    ctx.advance(10);
    e.seek(100);
    const starts = lastStarts(ctx, 3);
    expect(new Set(starts.map((s) => `${s.when}|${s.offset}`)).size).toBe(1);
    expect(starts[0]!.offset).toBe(100);
    expect(ctx.sources.slice(0, 3).every((s) => s.stopped >= 1)).toBe(true);
  });

  it("a lane that finishes decoding late joins in sync with the others", async () => {
    const ctx = new FakeCtx();
    const e = new StemEngine(ctx, 200);
    ["a", "b"].forEach((id) => e.addLane(id));
    e.setBuffer("a", buf());
    await e.play();
    ctx.advance(20); // playing for 20s before lane b arrives
    e.setBuffer("b", buf());
    const when = ctx.currentTime + START_LEAD_S;
    const b = ctx.sources.at(-1)!.started[0]!;
    expect(b.when).toBeCloseTo(when);
    // it must be heard at exactly the position lane a is at that instant
    expect(b.offset).toBeCloseTo(e["getPosition"]() + START_LEAD_S, 5);
  });

  it("native loop: sources loop between the same bounds and position wraps", async () => {
    const { ctx, e } = await rig();
    e.seek(10);
    e.setLoop(20, 30);
    await e.play();
    expect(
      ctx.sources.slice(-3).every((s) => s.loop && s.loopStart === 20 && s.loopEnd === 30),
    ).toBe(true);
    // started at 10 (before loop): reaches 30 after 20s, then wraps
    ctx.advance(START_LEAD_S + 25);
    expect(e.getPosition()).toBeCloseTo(20 + 5, 5);
    ctx.advance(10);
    expect(e.getPosition()).toBeCloseTo(25 + 5 - 10 + 10 - 5, 0); // still inside [20,30)
    expect(e.getPosition()).toBeGreaterThanOrEqual(20);
    expect(e.getPosition()).toBeLessThan(30);
  });

  it("starting past the loop end wraps to the loop start (matches Web Audio)", async () => {
    const { ctx, e } = await rig();
    e.setLoop(20, 30);
    e.seek(100);
    await e.play();
    expect(lastStarts(ctx, 3)[0]!.offset).toBe(20);
  });

  it("clearing the loop mid-play is seamless (no position jump)", async () => {
    const { ctx, e } = await rig();
    e.setLoop(20, 30);
    e.seek(25);
    await e.play();
    ctx.advance(START_LEAD_S + 2);
    const before = e.getPosition();
    e.clearLoop();
    expect(lastStarts(ctx, 3)[0]!.offset).toBeCloseTo(before, 5);
    expect(ctx.sources.at(-1)!.loop).toBe(false);
  });

  it("stops at the end of the track and replays from 0", async () => {
    const { ctx, e } = await rig();
    e.seek(199);
    await e.play();
    ctx.advance(5);
    e.tick();
    expect(e.getSnapshot().playing).toBe(false);
    expect(e.getSnapshot().ended).toBe(true);
    expect(e.getPosition()).toBe(200);
    await e.play();
    expect(lastStarts(ctx, 3)[0]!.offset).toBe(0);
  });

  it("pause freezes the position", async () => {
    const { ctx, e } = await rig();
    e.seek(10);
    await e.play();
    ctx.advance(START_LEAD_S + 7);
    e.pause();
    const p = e.getPosition();
    ctx.advance(50);
    expect(e.getPosition()).toBe(p);
    expect(p).toBeCloseTo(17, 5);
  });
});

describe("drift (3+ minutes of virtual time, with seeks, loops and jittery frames)", () => {
  /** Independent oracle: integrates a playhead step by step and wraps at the loop end. */
  class Oracle {
    pos = 0;
    loop: { start: number; end: number } | null = null;
    lead = START_LEAD_S;
    advance(dt: number) {
      const used = Math.min(this.lead, dt);
      this.lead -= used;
      this.pos += dt - used;
      if (this.loop && this.pos >= this.loop.end)
        this.pos = this.loop.start + (this.pos - this.loop.end);
    }
    restart() {
      this.lead = START_LEAD_S;
    }
  }

  it("engine position equals the oracle on every frame; all lanes share one anchor", async () => {
    const { ctx, e } = await rig(["vocals", "instrumental", "drums", "bass"], 240);
    const o = new Oracle();
    await e.play();
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let worst = 0;
    let elapsed = 0;
    let nextEvent = 25;
    let step = 0;
    while (elapsed < 200) {
      const dt = 0.008 + rand() * 0.025; // 30–120 fps jitter
      ctx.advance(dt);
      o.advance(dt);
      elapsed += dt;
      worst = Math.max(worst, Math.abs(e.getPosition() - o.pos));
      if (elapsed > nextEvent) {
        nextEvent += 25;
        step++;
        if (step % 4 === 1) {
          const target = rand() * 90; // leaves room to play on without reaching the end
          e.seek(target);
          o.pos = target;
          o.restart();
        } else if (step % 4 === 2) {
          const start = Math.floor(o.pos) + 1;
          e.setLoop(start, start + 8);
          o.loop = { start, end: start + 8 };
          o.restart();
        } else if (step % 4 === 3) {
          e.clearLoop();
          o.loop = null;
          o.restart();
        } else {
          e.pause();
          const held = e.getPosition();
          ctx.advance(5);
          expect(e.getPosition()).toBe(held);
          await e.play();
          o.restart();
        }
      }
    }
    expect(elapsed).toBeGreaterThan(180); // > 3 minutes of virtual playback
    expect(worst).toBeLessThan(1e-6);
    const last = ctx.sources.slice(-4).map((s) => s.started.at(-1)!);
    expect(new Set(last.map((s) => `${s.when}|${s.offset}`)).size).toBe(1);
  });
});

describe("StemEngine mixing", () => {
  it("mute/solo ramp lane gains over 15ms (no clicks)", async () => {
    const { ctx, e } = await rig();
    ctx.advance(1);
    e.setSoloed("vocals", true);
    const g = (id: string) =>
      (e as unknown as { lanes: Map<string, { gain: FakeGain }> }).lanes.get(id)!.gain.gain;
    expect(g("vocals").value).toBe(1);
    expect(g("drums").value).toBe(0);
    const ramp = g("drums")
      .events.filter((x) => x[0] === "ramp")
      .at(-1)!;
    expect(ramp[2]).toBeCloseTo(1 + 0.015);
  });

  it("A/B switches source at the same position without restarting audio", async () => {
    const { ctx, e } = await rig(["original", "vocals"], 200);
    e.setMode("ab");
    e.setAbSource("original");
    await e.play();
    ctx.advance(START_LEAD_S + 12);
    const startedBefore = ctx.sources.length;
    const pos = e.getPosition();
    e.setAbSource("vocals");
    expect(ctx.sources.length).toBe(startedBefore); // pure gain switch: no restart, no gap
    expect(e.getPosition()).toBeCloseTo(pos, 6);
    const lanes = (e as unknown as { lanes: Map<string, { gain: FakeGain }> }).lanes;
    expect(lanes.get("original")!.gain.gain.value).toBe(0);
    expect(lanes.get("vocals")!.gain.gain.value).toBe(1);
  });

  it("original lane can start muted for the stacked view", async () => {
    const ctx = new FakeCtx();
    const e = new StemEngine(ctx, 10);
    e.addLane("original", { muted: true });
    e.addLane("vocals");
    const gains = (e as unknown as { lanes: Map<string, { gain: FakeGain }> }).lanes;
    expect(gains.get("original")!.gain.gain.value).toBe(0);
    expect(gains.get("vocals")!.gain.gain.value).toBe(1);
  });

  it("publishes immutable snapshots on change (for useSyncExternalStore)", async () => {
    const { e } = await rig();
    const a = e.getSnapshot();
    expect(e.getSnapshot()).toBe(a);
    e.setMuted("drums", true);
    const b = e.getSnapshot();
    expect(b).not.toBe(a);
    expect(b.lanes.find((l) => l.id === "drums")!.muted).toBe(true);
  });

  it("loads via decodeAudioData and surfaces failures per lane", async () => {
    const ctx = new FakeCtx();
    const e = new StemEngine(ctx, 0);
    e.addLane("ok");
    e.addLane("bad");
    await e.load("ok", new ArrayBuffer(8));
    ctx.decodeAudioData = async () => {
      throw new Error("decode");
    };
    await expect(e.load("bad", new ArrayBuffer(8))).rejects.toThrow();
    const s = e.getSnapshot();
    expect(s.lanes.map((l) => l.status)).toEqual(["ready", "error"]);
    expect(e.duration).toBe(200);
  });
});

describe("iOS silent-switch handling", () => {
  it("declares a playback audio session when the platform supports it", async () => {
    const audioSession = { type: "auto" };
    vi.stubGlobal("navigator", { audioSession });
    const { e } = await rig();
    await e.unlock();
    expect(audioSession.type).toBe("playback");
    vi.unstubAllGlobals();
  });
  it("does nothing where audioSession is unavailable", async () => {
    vi.stubGlobal("navigator", {});
    const { e } = await rig();
    await expect(e.unlock()).resolves.toBeUndefined();
    vi.unstubAllGlobals();
  });
});
