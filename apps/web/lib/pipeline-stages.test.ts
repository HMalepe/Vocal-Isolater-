import { describe, expect, it } from "vitest";
import { etaSeconds, formatClock, stageStates, stagesFor } from "./pipeline-stages";
import { checkDuration, checkFile, formatBytes, isVideo } from "./client/validate-file";
import { barsFromChannel } from "./client/audio-meta";

describe("stagesFor", () => {
  it("matches the worker plan", () => {
    const ids = (o: Parameters<typeof stagesFor>[0]) => stagesFor(o).map((s) => s.id);
    expect(ids({ polish: "off", split_lead: false, split_drums: false, stems: 2 })).toEqual([
      "downloading",
      "separating",
      "encoding",
    ]);
    expect(ids({ polish: "studio", split_lead: true, stems: 2 })).toEqual([
      "downloading",
      "separating",
      "polishing",
      "splitting",
      "encoding",
    ]);
  });
  it("words the active label for the chosen options", () => {
    const s = stagesFor({ polish: "studio", split_lead: false, stems: 4 });
    expect(s.find((x) => x.id === "polishing")?.active).toMatch(/noise/);
    expect(s.find((x) => x.id === "separating")?.active).toMatch(/every stem/);
  });
});

describe("stageStates", () => {
  const stages = stagesFor({ polish: "light", split_lead: false, stems: 2 });
  it("marks earlier stages done and the current one active", () => {
    expect(stageStates(stages, "polishing")).toEqual(["done", "done", "active", "pending"]);
  });
  it("is all pending while queued and all done when finished", () => {
    expect(stageStates(stages, "queued")).toEqual(["pending", "pending", "pending", "pending"]);
    expect(stageStates(stages, "done")).toEqual(["done", "done", "done", "done"]);
  });
});

describe("eta + clock", () => {
  it("waits for signal then extrapolates", () => {
    expect(etaSeconds(2, 50)).toBeNull();
    expect(etaSeconds(10, 2)).toBeNull();
    expect(etaSeconds(30, 50)).toBe(30);
    expect(etaSeconds(30, 100)).toBeNull();
  });
  it("formats m:ss", () => {
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(-3)).toBe("0:00");
  });
});

describe("file validation", () => {
  it("accepts audio and rejects others with friendly copy", () => {
    expect(checkFile({ name: "a.MP3", size: 10 }).ok).toBe(true);
    const bad = checkFile({ name: "a.exe", size: 10 });
    expect(!bad.ok && bad.message).toMatch(/MP3, WAV, FLAC or MP4/);
    expect(checkFile({ name: "a.wav", size: 0 }).ok).toBe(false);
    expect(checkFile({ name: "a.wav", size: 101 * 1024 * 1024 }).ok).toBe(false);
  });
  it("accepts video up to 500 MB (audio is extracted in the browser)", () => {
    expect(checkFile({ name: "clip.MP4", size: 300 * 1024 * 1024 }).ok).toBe(true);
    expect(isVideo("clip.webm")).toBe(true);
    expect(isVideo("song.mp3")).toBe(false);
    expect(checkFile({ name: "clip.mov", size: 501 * 1024 * 1024 }).ok).toBe(false);
  });
  it("enforces the 15 minute limit", () => {
    expect(checkDuration(899).ok).toBe(true);
    expect(checkDuration(901).ok).toBe(false);
  });
  it("formats sizes", () => {
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatBytes(10)).toBe("1 KB");
  });
});

describe("waveform bars", () => {
  it("normalises to 0..1", () => {
    const data = new Float32Array(1000).map((_, i) => (i < 500 ? 0.2 : 0.8));
    const bars = barsFromChannel(data, 10);
    expect(Math.max(...bars)).toBe(1);
    expect(bars[0]).toBeCloseTo(0.25);
  });
});

describe("drum split stage", () => {
  it("runs after the lead/backing split, before export, and only when asked", () => {
    const ids = (o: Parameters<typeof stagesFor>[0]) => stagesFor(o).map((s) => s.id);
    expect(ids({ polish: "light", split_lead: true, split_drums: true, stems: 4 })).toEqual([
      "downloading",
      "separating",
      "polishing",
      "splitting",
      "drumsplit",
      "encoding",
    ]);
    expect(ids({ polish: "off", split_lead: false, split_drums: false, stems: 4 })).not.toContain(
      "drumsplit",
    );
  });
  it("is marked active while the worker reports drumsplit", () => {
    const stages = stagesFor({ polish: "off", split_lead: false, split_drums: true, stems: 6 });
    expect(stageStates(stages, "drumsplit")).toEqual(["done", "done", "active", "pending"]);
  });
});
