import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const JOB = "d".repeat(32);
const MP3 = fs.readFileSync(path.resolve(__dirname, "fixtures/clip10s.mp3"));
const AUDIO = path.resolve(__dirname, "../../worker/tests/fixtures/clip10s.wav");
const OPTIONS = { mode: "both", polish: "light", split_lead: true, stems: 2, quality: "standard" };
const peaks = Array.from({ length: 2000 }, (_, i) => [
  -0.5 * Math.abs(Math.sin(i / 30)),
  0.5 * Math.abs(Math.sin(i / 30)),
]);
const stem = (kind: string, format = "mp3") => ({
  kind,
  format,
  file: `${kind}.${format}`,
  durationS: 10,
  url: `/api/jobs/${JOB}/stems/${kind}.${format}`,
  peaksUrl: `/api/jobs/${JOB}/peaks/${kind}`,
});
const job = (over: Record<string, unknown> = {}) => ({
  id: JOB,
  filename: "clip10s.wav",
  status: "done",
  progress: 100,
  options: OPTIONS,
  createdAt: 1700000000,
  processingS: 12,
  bpm: 120,
  key: "A minor",
  errorCode: null,
  errorMessage: null,
  stems: ["original", "vocals", "instrumental"].flatMap((k) =>
    k === "original" ? [stem(k)] : [stem(k), stem(k, "wav")],
  ),
  ...over,
});

async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .slice(0, 2)
        .map((n) => n.target.join(" "))
        .join(" | ")}`,
  );
  expect(summary, `${label}: axe violations`).toEqual([]);
}

test("home: empty drop zone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("dropzone")).toBeVisible();
  await audit(page, "home");
});

test("home: file chosen with every option visible", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(AUDIO);
  await expect(page.getByTestId("options")).toBeVisible();
  await audit(page, "options");
});

test("home: validation error state", async ({ page }) => {
  await page.goto("/");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByText(/MP3, WAV, FLAC or MP4/).first()).toBeVisible();
  await audit(page, "error");
});

test("job: progress", async ({ page }) => {
  await page.route(`**/api/jobs/${JOB}`, (r) =>
    r.fulfill({ json: job({ status: "polishing", progress: 55, stems: [] }) }),
  );
  await page.goto(`/job/${JOB}`);
  await expect(page.getByRole("progressbar", { name: "Job progress" })).toBeVisible();
  await audit(page, "progress");
});

test("job: failed and not found", async ({ page }) => {
  await page.route(`**/api/jobs/${JOB}`, (r) =>
    r.fulfill({
      json: job({ status: "failed", errorCode: "TIMEOUT", errorMessage: "Too long.", stems: [] }),
    }),
  );
  await page.goto(`/job/${JOB}`);
  await expect(page.getByRole("heading", { name: "That one didn't work" })).toBeVisible();
  await audit(page, "failed");
  await page.unroute(`**/api/jobs/${JOB}`);
  await page.route(`**/api/jobs/${JOB}`, (r) =>
    r.fulfill({ status: 404, json: { error: "gone" } }),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "Job not found" })).toBeVisible();
  await audit(page, "not found");
});

test("job: finished player (stems view, A/B view, shortcuts dialog)", async ({ page }) => {
  await page.route(`**/api/jobs/${JOB}`, (r) => r.fulfill({ json: job() }));
  await page.route(`**/api/jobs/${JOB}/peaks/*`, (r) => r.fulfill({ json: peaks }));
  await page.route(`**/api/jobs/${JOB}/stems/*.mp3`, (r) =>
    r.fulfill({ body: MP3, contentType: "audio/mpeg" }),
  );
  await page.goto(`/job/${JOB}`);
  await expect(page.getByLabel(/^Loading /)).toHaveCount(0, { timeout: 15_000 });
  await audit(page, "player stems");
  await page.keyboard.press("a");
  await expect(page.getByTestId("ab-view")).toBeVisible();
  await audit(page, "player A/B");
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toBeVisible();
  await audit(page, "shortcuts dialog");
});

test("library: empty, populated, error", async ({ page }) => {
  await page.route("**/api/jobs", (r) => r.fulfill({ json: { jobs: [] } }));
  await page.goto("/library");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await audit(page, "library empty");
  await page.unroute("**/api/jobs");
  await page.route("**/api/jobs", (r) =>
    r.fulfill({
      json: { jobs: [job(), job({ id: "e".repeat(32), status: "failed", stems: [] })] },
    }),
  );
  await page.reload();
  await expect(page.getByRole("link", { name: "clip10s.wav" }).first()).toBeVisible();
  await audit(page, "library populated");
  await page.unroute("**/api/jobs");
  await page.route("**/api/jobs", (r) =>
    r.fulfill({ status: 503, json: { error: "down", code: "WORKER_DOWN" } }),
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await audit(page, "library error");
});

test("404 page", async ({ page }) => {
  await page.goto("/definitely-not-a-page");
  await expect(page.getByRole("heading", { name: "Nothing here." })).toBeVisible();
  await audit(page, "404");
});
