/** Duration via <audio> metadata; null if the browser can't read the file. */
export function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("audio");
    const done = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    el.preload = "metadata";
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? el.duration : null);
    el.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    el.src = url;
  });
}

const DECODE_LIMIT = 40 * 1024 * 1024; // decoding very large files can exhaust memory

/** min/max-free amplitude bars for the file card. Returns null if it can't be decoded cheaply. */
export async function quickWaveform(file: File, bars = 64): Promise<number[] | null> {
  if (file.size > DECODE_LIMIT) return null;
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    void ctx.close();
    return barsFromChannel(buf.getChannelData(0), bars);
  } catch {
    return null;
  }
}

export function barsFromChannel(data: Float32Array, bars: number): number[] {
  const out: number[] = [];
  const size = Math.max(1, Math.floor(data.length / bars));
  let max = 0;
  for (let b = 0; b < bars; b++) {
    let peak = 0;
    for (let i = b * size; i < Math.min(data.length, (b + 1) * size); i++) {
      peak = Math.max(peak, Math.abs(data[i] ?? 0));
    }
    out.push(peak);
    max = Math.max(max, peak);
  }
  return max > 0 ? out.map((v) => v / max) : out;
}
