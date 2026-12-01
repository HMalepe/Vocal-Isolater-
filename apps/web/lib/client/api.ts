import { JobView, type JobOptions } from "@stemcraft/shared";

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

/** Upload with progress (fetch can't report upload progress). */
export function createJob(
  file: File,
  options: JobOptions,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/jobs");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () =>
      reject(new ApiFailure("Upload failed. Check your connection and try again.", 0, "OFFLINE"));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    xhr.onload = () => {
      let body: { jobId?: string; error?: string; code?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 202 && body.jobId) resolve(body.jobId);
      else reject(new ApiFailure(body.error ?? "Upload failed.", xhr.status, body.code));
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
