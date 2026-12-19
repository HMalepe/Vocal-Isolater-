import { JobView, type JobOptions } from "@stemcraft/shared";
import { uploadErrorMessage } from "./upload-errors";

export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
  get offline() {
    return this.status === 0;
  }
}

async function failure(res: Response): Promise<ApiFailure> {
  try {
    const b = (await res.json()) as { error?: string; code?: string };
    return new ApiFailure(b.error ?? "Something went wrong.", res.status, b.code);
  } catch {
    return new ApiFailure("Something went wrong.", res.status);
  }
}

export async function getJob(id: string, signal?: AbortSignal): Promise<JobView> {
  let res: Response;
  try {
    res = await fetch(`/api/jobs/${id}`, { cache: "no-store", signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiFailure("You're offline. We'll keep trying.", 0, "OFFLINE");
  }
  if (!res.ok) throw await failure(res);
  return JobView.parse(await res.json());
}

export async function cancelJob(id: string): Promise<void> {
  const res = await fetch(`/api/jobs/${id}/cancel`, { method: "POST" });
  if (!res.ok) throw await failure(res);
}

export async function deleteJob(id: string): Promise<void> {
  const res = await fetch(`/api/jobs/${id}`, { method: "DELETE" });
  if (!res.ok) throw await failure(res);
}

/** Upload straight to the worker with progress (fetch can't report upload progress). */
export async function createJob(
  file: File,
  options: JobOptions,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  let target: { url: string; headers: Record<string, string> };
  try {
    const res = await fetch("/api/uploads/sign", { method: "POST", signal });
    if (!res.ok) throw await failure(res);
    target = (await res.json()) as typeof target;
  } catch (e) {
    if (e instanceof ApiFailure || (e as Error).name === "AbortError") throw e;
    throw new ApiFailure("Upload failed. Check your connection and try again.", 0, "OFFLINE");
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", target.url);
    for (const [k, v] of Object.entries(target.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => {
      const u = uploadErrorMessage(0);
      reject(new ApiFailure(u.message, 0, u.code));
    };
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    xhr.onload = () => {
      let body: { jobId?: string; detail?: unknown } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 202 && body.jobId) return resolve(body.jobId);
      const u = uploadErrorMessage(xhr.status, body.detail);
      reject(new ApiFailure(u.message, xhr.status, u.code));
    };
    signal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    form.set("file", file);
    form.set("options", JSON.stringify(options));
    xhr.send(form);
  });
}

export async function listJobs(signal?: AbortSignal): Promise<JobView[]> {
  let res: Response;
  try {
    res = await fetch("/api/jobs", { cache: "no-store", signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiFailure("You're offline.", 0, "OFFLINE");
  }
  if (!res.ok) throw await failure(res);
  const body = (await res.json()) as { jobs: unknown[] };
  return body.jobs.map((j) => JobView.parse(j));
}
