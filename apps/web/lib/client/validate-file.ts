import { ALLOWED_AUDIO_EXT, MAX_UPLOAD_BYTES } from "@stemcraft/shared";

export const MAX_DURATION_S = 15 * 60;

export type FileCheck = { ok: true } | { ok: false; message: string };

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i).toLowerCase();
}

/** Synchronous checks (type, size). Duration is checked once metadata is readable. */
export function checkFile(file: { name: string; size: number }): FileCheck {
  if (!(ALLOWED_AUDIO_EXT as readonly string[]).includes(extOf(file.name))) {
    return { ok: false, message: "That file isn't audio we can read. Try MP3, WAV or FLAC." };
  }
  if (file.size === 0) return { ok: false, message: "That file is empty." };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, message: "That file is over the 100 MB limit." };
  }
  return { ok: true };
}

export function checkDuration(seconds: number): FileCheck {
  if (seconds > MAX_DURATION_S) {
    return {
      ok: false,
      message: `That track is ${Math.ceil(seconds / 60)} minutes. The limit is ${MAX_DURATION_S / 60}.`,
    };
  }
  return { ok: true };
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
