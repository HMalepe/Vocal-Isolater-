"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { ALLOWED_AUDIO_EXT } from "@stemcraft/shared";
import { cn } from "@/lib/utils";
import { VIDEO_EXT, checkFile } from "@/lib/client/validate-file";

export function DropZone({ onFile, disabled }: { onFile: (f: File) => void; disabled?: boolean }) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();

  const accept = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      const res = checkFile(file);
      if (!res.ok) return setError(res.message);
      setError(null);
      onFile(file);
    },
    [onFile],
  );

  // paste a file from the clipboard anywhere on the page
  useEffect(() => {
    if (disabled) return;
    const onPaste = (e: ClipboardEvent) => accept(e.clipboardData?.files?.[0]);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [accept, disabled]);

  return (
    <div>
      <motion.label
        htmlFor={inputId}
        data-testid="dropzone"
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          accept(e.dataTransfer.files[0]);
        }}
        animate={over && !reduce ? { scale: 1.01 } : { scale: 1 }}
        transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "group relative flex min-h-[260px] w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl p-8 text-center",
          "border border-dashed border-border bg-surface-1 transition-[border-color,box-shadow,background-color] duration-250",
          "hover:border-stem-vocals/60 focus-within:border-stem-vocals",
          over &&
            "border-stem-instrumental bg-surface-2 shadow-[0_0_0_1px_var(--color-stem-instrumental),0_0_48px_-8px_rgb(34_211_238/0.45)]",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-accent-gradient text-white shadow-glow">
          <UploadCloud className="size-7" aria-hidden />
        </span>
        <span className="space-y-1">
          <span className="block text-2xl font-semibold tracking-tight">Drop a track.</span>
          <span className="block text-text-dim">
            or <span className="text-foreground underline underline-offset-4">browse</span> · or
            paste a file
          </span>
        </span>
        <span className="text-xs text-text-dim">
          MP3, WAV, FLAC, M4A, OGG or video (MP4, MOV, WEBM) · up to 15 min of audio
        </span>
        <input
          ref={input}
          id={inputId}
          type="file"
          className="sr-only"
          accept={[...ALLOWED_AUDIO_EXT, ...VIDEO_EXT].join(",") + ",audio/*,video/*"}
          disabled={disabled}
          onChange={(e) => {
            accept(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </motion.label>
      <p role="alert" className={cn("mt-3 min-h-5 text-sm text-danger", !error && "sr-only")}>
        {error}
      </p>
    </div>
  );
}
