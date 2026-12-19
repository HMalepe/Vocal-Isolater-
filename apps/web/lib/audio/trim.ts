/** Client-side cutting: decode, slice a time range, encode 16-bit PCM WAV. No dependencies. */

export type Pcm = { channels: Float32Array[]; sampleRate: number };

export function sliceChannels(pcm: Pcm, start: number, end: number): Float32Array[] {
  const total = pcm.channels[0]?.length ?? 0;
  const a = Math.min(total, Math.max(0, Math.round(start * pcm.sampleRate)));
  const b = Math.min(total, Math.max(a, Math.round(end * pcm.sampleRate)));
  return pcm.channels.map((c) => c.slice(a, b));
}

export function encodeWav(channels: Float32Array[], sampleRate: number): Blob {
  const n = channels[0]?.length ?? 0;
  const ch = channels.length;
  const view = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const text = (o: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + n * ch * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, ch, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, channels[c]![i]!));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([view], { type: "audio/wav" });
}

/** Cut [start, end] seconds out of an already decoded AudioBuffer and return it as a WAV blob. */
export function cutBufferToWav(buf: AudioBuffer, start: number, end: number): Blob {
  const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  return encodeWav(
    sliceChannels({ channels, sampleRate: buf.sampleRate }, start, end),
    buf.sampleRate,
  );
}

/**
 * Decode an uploaded audio or video file and return [start, end] seconds of its audio as a WAV
 * File (end defaults to the whole track). A stereo cut that would exceed `maxBytes` is downmixed
 * to mono so long tracks still fit the upload limit.
 */
export async function trimFileToWav(
  file: File,
  start: number,
  end?: number,
  maxBytes = Infinity,
): Promise<File> {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const pcm = {
      channels: Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)),
      sampleRate: buf.sampleRate,
    };
    let channels = sliceChannels(pcm, start, end ?? buf.duration);
    if (channels.length > 1 && 44 + (channels[0]?.length ?? 0) * channels.length * 2 > maxBytes) {
      channels = [downmix(channels)];
    }
    const base = file.name.replace(/\.[^.]+$/, "");
    return new File([encodeWav(channels, buf.sampleRate)], `${base} (audio).wav`, {
      type: "audio/wav",
    });
  } finally {
    void ctx.close();
  }
}

export function downmix(channels: Float32Array[]): Float32Array {
  const out = new Float32Array(channels[0]?.length ?? 0);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i]! += c[i]! / channels.length;
  return out;
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
