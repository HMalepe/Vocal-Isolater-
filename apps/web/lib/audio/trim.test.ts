import { describe, expect, it } from "vitest";
import { downmix, encodeWav, sliceChannels } from "./trim";

describe("sliceChannels", () => {
  const pcm = { channels: [Float32Array.from({ length: 100 }, (_, i) => i)], sampleRate: 10 };

  it("cuts the requested seconds", () => {
    const [c] = sliceChannels(pcm, 2, 5);
    expect(c!.length).toBe(30);
    expect(c![0]).toBe(20);
  });

  it("clamps to the track and never goes negative", () => {
    expect(sliceChannels(pcm, -3, 999)[0]!.length).toBe(100);
    expect(sliceChannels(pcm, 8, 4)[0]!.length).toBe(0);
  });
});

describe("encodeWav", () => {
  it("writes a valid 16-bit PCM header and the right size", async () => {
    const blob = encodeWav(
      [new Float32Array([0, 1, -1, 0.5]), new Float32Array([0, 0, 0, 0])],
      44100,
    );
    expect(blob.size).toBe(44 + 4 * 2 * 2);
    const v = new DataView(await blob.arrayBuffer());
    const tag = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(o + i)));
    expect([tag(0), tag(8), tag(36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getInt16(48, true)).toBe(0x7fff); // sample 1 of ch 0 = +1.0
    expect(v.getInt16(52, true)).toBe(-0x8000); // sample 2 of ch 0 = -1.0
  });
});

describe("downmix", () => {
  it("averages channels", () => {
    const m = downmix([Float32Array.from([1, 0, -1]), Float32Array.from([0, 0, -1])]);
    expect([...m]).toEqual([0.5, 0, -1]);
  });
});
