/** Friendly copy for errors the worker returns to a direct browser upload. */
export function uploadErrorMessage(
  status: number,
  detail?: unknown,
): { message: string; code: string } {
  switch (status) {
    case 0:
      return { message: "Upload failed. Check your connection and try again.", code: "OFFLINE" };
    case 401:
      return { message: "The upload was rejected (expired signature). Try again.", code: "AUTH" };
    case 413:
      return { message: "That file is over the 100 MB limit.", code: "TOO_LARGE" };
    case 415:
      return {
        message: "That file isn't audio we can read. Try MP3, WAV or FLAC.",
        code: "BAD_TYPE",
      };
    case 422:
      return {
        message:
          typeof detail === "string" && detail.length < 160
            ? detail
            : "Those options aren't valid.",
        code: "INVALID",
      };
    default:
      return { message: "The worker had a problem. Try again in a moment.", code: "WORKER_ERROR" };
  }
}
