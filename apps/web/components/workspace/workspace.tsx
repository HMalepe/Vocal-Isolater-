"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { JobOptions, MAX_UPLOAD_BYTES } from "@stemcraft/shared";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ApiFailure, createJob } from "@/lib/client/api";
import { quickWaveform, readDuration } from "@/lib/client/audio-meta";
import { checkDuration } from "@/lib/client/validate-file";
import { trimFileToWav } from "@/lib/audio/trim";
import { DropZone } from "./drop-zone";
import { FileCard } from "./file-card";
import { OptionsPanel } from "./options-panel";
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
      const check = checkDuration(d);
      if (!check.ok) {
        setFile(null);
        return setError(check.message);
      }
      setDuration(d);
      setTrim({ on: false, start: 0, end: Math.floor(d * 2) / 2 });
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
      const cut = trim.on && duration !== null && (trim.start > 0 || trim.end < duration - 0.5);
      if (cut) {
        setPreparing(true);
        try {
          upload = await trimFileToWav(file, trim.start, trim.end);
        } catch {
          throw new ApiFailure(
            "Couldn't cut that file in the browser. Turn trim off and try again.",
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
            {duration !== null ? (
              <TrimPanel duration={duration} value={trim} onChange={setTrim} disabled={uploading} />
            ) : null}
            <OptionsPanel value={options} onChange={setOptions} disabled={uploading} />
            {preparing ? (
              <p className="text-sm text-text-dim" role="status">
                Cutting your selection…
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
