"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { JobOptions, MAX_UPLOAD_BYTES } from "@stemcraft/shared";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ApiFailure, createJob } from "@/lib/client/api";
import { quickWaveform, readDuration } from "@/lib/client/audio-meta";
import { MAX_DURATION_S, isVideo } from "@/lib/client/validate-file";
import { trimFileToWav } from "@/lib/audio/trim";
import { DropZone } from "./drop-zone";
import { FileCard } from "./file-card";
import { OptionsPanel } from "./options-panel";
import { Segmented } from "@/components/ui/segmented";
import { TrimPanel, type Trim } from "./trim-panel";

export const JOB_START_KEY = (id: string) => `stemcraft:start:${id}`;

export function Workspace() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [bars, setBars] = useState<number[] | null>(null);
  const [trim, setTrim] = useState<Trim>({ on: false, start: 0, end: 0 });
  const [preparing, setPreparing] = useState(false);
  const [options, setOptions] = useState<JobOptions>(() => JobOptions.parse({}));
  const [uploading, setUploading] = useState(false);
  const [fraction, setFraction] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  async function pick(f: File) {
    setError(null);
    setFile(f);
    setDuration(null);
    setBars(null);
    const d = await readDuration(f);
    if (d !== null) {
      setDuration(d);
      // longer than the limit: start with the first 15 minutes selected, the user can move it
      const tooLong = d > MAX_DURATION_S;
      setTrim({ on: tooLong, start: 0, end: tooLong ? MAX_DURATION_S : Math.floor(d * 2) / 2 });
    }
    setBars(await quickWaveform(f));
  }

  async function start() {
    if (!file) return;
    setUploading(true);
    setFraction(0);
    setError(null);
    abort.current = new AbortController();
    try {
      let upload = file;
      const selected = trim.on && duration !== null ? trim.end - trim.start : duration;
      if (selected !== null && selected > MAX_DURATION_S + 0.5) {
        throw new ApiFailure(`Select ${MAX_DURATION_S / 60} minutes or less.`, 422);
      }
      // video always goes through the browser so only its audio is uploaded
      const cut =
        isVideo(file.name) ||
        (trim.on && duration !== null && (trim.start > 0 || trim.end < duration - 0.5));
      if (cut) {
        setPreparing(true);
        try {
          upload = await trimFileToWav(
            file,
            trim.on ? trim.start : 0,
            trim.on ? trim.end : undefined,
            MAX_UPLOAD_BYTES,
          );
        } catch {
          throw new ApiFailure(
            "Couldn't read the audio in that file. Try another file or format.",
            0,
          );
        } finally {
          setPreparing(false);
        }
        if (upload.size > MAX_UPLOAD_BYTES) {
          throw new ApiFailure("That cut is over the 100 MB limit. Select a shorter part.", 413);
        }
      }
      const id = await createJob(upload, options, setFraction, abort.current.signal);
      try {
        sessionStorage.setItem(JOB_START_KEY(id), String(Date.now()));
      } catch {}
      router.push(`/job/${id}`);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setUploading(false);
      setError(e instanceof ApiFailure ? e.message : "Upload failed. Try again.");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Studio-grade <span className="text-accent-gradient">stems</span>.
        </h1>
        <p className="text-text-dim">Isolate vocals and instrumentals from any song.</p>
        <Segmented
          label="What to isolate"
          className="mt-2"
          value={options.mode}
          onChange={(mode) =>
            // vocal-only steps are pointless when only the instrumental is wanted
            setOptions({
              ...options,
              mode,
              ...(mode === "instrumental" ? { polish: "off", split_lead: false } : {}),
            })
          }
          disabled={uploading}
          options={[
            { value: "vocals", label: "Vocals" },
            { value: "instrumental", label: "Instrumental" },
            { value: "both", label: "Both" },
          ]}
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!file ? (
          <motion.div
            key="drop"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <DropZone onFile={pick} />
            {error ? (
              <p role="alert" className="mt-3 text-sm text-danger">
                {error}
              </p>
            ) : null}
          </motion.div>
        ) : (
          <motion.div
            key="configure"
            className="space-y-4"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <FileCard
              file={file}
              duration={duration}
              bars={bars}
              disabled={uploading}
              onRemove={() => {
                setFile(null);
                setError(null);
              }}
            />
            {isVideo(file.name) ? (
              <p className="text-sm text-text-dim">
                Video detected. Its audio is extracted in your browser and only that is uploaded.
              </p>
            ) : null}
            {duration !== null ? (
              <TrimPanel duration={duration} value={trim} onChange={setTrim} disabled={uploading} />
            ) : null}
            <OptionsPanel value={options} onChange={setOptions} disabled={uploading} />
            {preparing ? (
              <p className="text-sm text-text-dim" role="status">
                Preparing your audio…
              </p>
            ) : null}
            {uploading && !preparing ? (
              <Progress value={Math.round(fraction * 100)} aria-label="Uploading" className="gap-2">
                <p className="w-full text-sm text-text-dim" role="status">
                  Uploading… <span data-timecode>{Math.round(fraction * 100)}%</span>
                </p>
              </Progress>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            ) : null}
            <Button size="lg" className="w-full" onClick={start} loading={uploading}>
              {uploading ? "Uploading" : "Isolate"}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
