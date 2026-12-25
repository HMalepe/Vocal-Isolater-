import { expect, test, type Page, type Route } from "@playwright/test";
import path from "node:path";

const JOB = "a".repeat(32);
const AUDIO = path.resolve(__dirname, "../../worker/tests/fixtures/clip10s.wav");
const OPTIONS = { mode: "both", polish: "off", split_lead: false, stems: 2, quality: "standard" };

const view = (over: Record<string, unknown> = {}) => ({
  id: JOB,
  filename: "clip10s.wav",
  status: "queued",
  progress: 0,
  options: OPTIONS,
  createdAt: 1,
  processingS: null,
  bpm: null,
  key: null,
  errorCode: null,
  errorMessage: null,
  stems: [],
  ...over,
});

/** Mock the Next API (worker is out of scope for UI e2e). `sequence` is consumed per GET. */
async function mockApi(
  page: Page,
  sequence: Record<string, unknown>[],
  captured: { body?: string; signature?: string } = {},
) {
  let i = 0;
  // uploads are signed by Next, then sent straight to the worker (mocked at worker.test)
  await page.route("**/api/uploads/sign", (route) =>
    route.fulfill({
      json: {
        url: "http://worker.test/jobs",
        headers: { "x-timestamp": "1", "x-signature": "sig" },
      },
    }),
  );
  await page.route("http://worker.test/**", async (route: Route) => {
    captured.body = route.request().postData() ?? "";
    captured.signature = route.request().headers()["x-signature"];
    return route.fulfill({
      status: 202,
      json: { jobId: JOB },
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  });
  await page.route("**/api/jobs", (route: Route) => route.fulfill({ json: { jobs: [] } }));
  await page.route(`**/api/jobs/${JOB}`, (route) => {
    const next = sequence[Math.min(i++, sequence.length - 1)];
    return route.fulfill({ json: next });
  });
}

test("drop → options → progress → result", async ({ page }) => {
  const captured: { body?: string; signature?: string } = {};
  const done = view({
    status: "done",
    progress: 100,
    bpm: 120,
    key: "A minor",
    stems: [
      {
        kind: "vocals",
        format: "mp3",
        file: "vocals.mp3",
        durationS: 10,
        url: `/api/jobs/${JOB}/stems/vocals.mp3`,
        peaksUrl: `/api/jobs/${JOB}/peaks/vocals`,
      },
      {
        kind: "instrumental",
        format: "mp3",
        file: "instrumental.mp3",
        durationS: 10,
        url: `/api/jobs/${JOB}/stems/instrumental.mp3`,
        peaksUrl: `/api/jobs/${JOB}/peaks/instrumental`,
      },
    ],
  });
  await mockApi(
    page,
    [
      view({ status: "separating", progress: 30 }),
      view({ status: "polishing", progress: 60, options: { ...OPTIONS, polish: "light" } }),
      done,
    ],
    captured,
  );

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Studio-grade/ })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(AUDIO);

  await expect(page.getByTestId("file-card")).toContainText("clip10s.wav");
  await expect(page.getByTestId("file-card")).toContainText("0:10");
  await page.getByRole("radio", { name: "Light" }).click();
  await page.getByRole("radio", { name: "Vocals", exact: true }).click();
  await page.getByRole("switch", { name: "Lead / backing split" }).click();
  await page.getByRole("button", { name: "Isolate" }).click();

  await expect(page).toHaveURL(new RegExp(`/job/${JOB}$`));
  // the upload went straight to the worker, so it has been captured by the time we navigate
  expect((captured.body ?? "").length).toBeGreaterThan(100);
  expect(captured.signature).toBe("sig"); // sent directly to the worker with the server-issued signature
  expect(captured.body).toContain('"polish":"light"');
  expect(captured.body).toContain('"mode":"vocals"');
  expect(captured.body).toContain('"split_lead":true');

  await expect(page.getByRole("progressbar", { name: "Job progress" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clean. Ready to download." })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId("stem-player")).toBeVisible();
  await expect(page.getByTestId("lane-vocals")).toBeVisible();
  await page.getByRole("button", { name: /^Download clip10s\.wav$/ }).click();
  await expect(page.getByRole("menuitem", { name: "All stems · MP3 320" })).toHaveAttribute(
    "href",
    `/api/jobs/${JOB}/zip?format=mp3`,
  );
  await expect(page.getByRole("link", { name: "Upload another" })).toBeVisible();
});

test("rejects non-audio files with friendly copy", async ({ page }) => {
  await page.goto("/");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
  await expect(page.getByText(/MP3, WAV, FLAC or MP4/).first()).toBeVisible();
  await expect(page.getByTestId("file-card")).toHaveCount(0);
});

test("max quality is disabled in multi-stem mode", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(AUDIO);
  await page.getByRole("radio", { name: /^6/ }).click();
  await expect(page.getByRole("switch", { name: "Max quality" })).toBeDisabled();
});

test("split drums needs 4 or 6 stems, and is sent with the job", async ({ page }) => {
  const captured: { body?: string; signature?: string } = {};
  await mockApi(page, [view({ status: "separating", progress: 10 })], captured);
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(AUDIO);
  const toggle = page.getByRole("switch", { name: "Split drums" });
  await expect(toggle).toBeDisabled(); // 2 stems: there is no drum stem to split
  await page.getByRole("radio", { name: /^4/ }).click();
  await expect(toggle).toBeEnabled();
  await toggle.click();
  await page.getByRole("radio", { name: /^2/ }).click(); // back to 2 stems clears it
  await expect(toggle).toBeDisabled();
  await expect(toggle).not.toBeChecked();
  await page.getByRole("radio", { name: /^4/ }).click();
  await toggle.click();
  await page.getByRole("button", { name: "Isolate" }).click();
  await expect(page).toHaveURL(new RegExp(`/job/${JOB}$`));
  expect(captured.body).toContain('"split_drums":true');
  expect(captured.body).toContain('"stems":4');
});

test("refresh resumes progress; failure shows friendly error", async ({ page }) => {
  await mockApi(page, [view({ status: "separating", progress: 40 })]);
  await page.goto(`/job/${JOB}`);
  await expect(page.getByText("Pulling the vocals…")).toBeVisible();
  await page.reload();
  await expect(page.getByText("40")).toBeVisible();

  await page.unroute(`**/api/jobs/${JOB}`);
  await page.route(`**/api/jobs/${JOB}`, (r) =>
    r.fulfill({
      json: view({
        status: "failed",
        errorCode: "INVALID_AUDIO",
        errorMessage: "That file isn't audio we can read. Try MP3, WAV or FLAC.",
      }),
    }),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "That one didn't work" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Upload another" })).toBeVisible();
});

test("unknown job shows not-found", async ({ page }) => {
  await page.route("**/api/jobs/*", (r) =>
    r.fulfill({ status: 404, json: { error: "gone", code: "NOT_FOUND" } }),
  );
  await page.goto(`/job/${"b".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "Job not found" })).toBeVisible();
});

test("cancel returns home", async ({ page }) => {
  await mockApi(page, [view({ status: "separating", progress: 20 })]);
  await page.route(`**/api/jobs/${JOB}/cancel`, (r) => r.fulfill({ json: { status: "canceled" } }));
  await page.goto(`/job/${JOB}`);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL("/");
});

test("no horizontal overflow", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(AUDIO);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test.describe("library", () => {
  test("empty state, then lists and deletes jobs", async ({ page }) => {
    await page.route("**/api/jobs", (r) => r.fulfill({ json: { jobs: [] } }));
    await page.goto("/library");
    await expect(page.getByText("Nothing here yet.")).toBeVisible();

    const jobs = [view({ status: "done", progress: 100, bpm: 120, key: "A minor" })];
    await page.unroute("**/api/jobs");
    await page.route("**/api/jobs", (r) => r.fulfill({ json: { jobs } }));
    await page.route(`**/api/jobs/${JOB}`, (r) => r.fulfill({ status: 204, body: "" }));
    await page.reload();
    await expect(page.getByRole("link", { name: "clip10s.wav" })).toBeVisible();
    await expect(page.getByText("120 BPM")).toBeVisible();
    await page.getByRole("button", { name: "Delete clip10s.wav" }).click();
    await expect(page.getByRole("link", { name: "clip10s.wav" })).toHaveCount(0);
  });

  test("shows a retryable error when the worker is down", async ({ page }) => {
    await page.route("**/api/jobs", (r) =>
      r.fulfill({
        status: 503,
        json: { error: "Can't reach the worker right now.", code: "WORKER_DOWN" },
      }),
    );
    await page.goto("/library");
    await expect(
      page.getByRole("alert").filter({ hasText: "Can't reach the worker" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  });
});

test("inner pages have a Back button on phones; Home does not", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Back is shown only below the md breakpoint");
  await page.route("**/api/jobs", (r) => r.fulfill({ json: { jobs: [] } }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
  await page.goto("/library");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL("/");
  // opened directly (no history): Back falls back to Home instead of doing nothing
  await page.goto("/library");
  await page.evaluate(() => window.history.replaceState(null, "", "/library"));
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL("/");
});
