import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const JOB = "c".repeat(32);
const MP3 = fs.readFileSync(path.resolve(__dirname, "fixtures/clip10s.mp3"));
const OPTIONS = { mode: "both", polish: "off", split_lead: false, stems: 2, quality: "standard" };
const peaks = Array.from({ length: 2000 }, (_, i) => {
  const a = 0.15 + 0.7 * Math.abs(Math.sin(i / 40));
  return [-a, a];
});

const stem = (kind: string, format: "mp3" | "wav" = "mp3") => ({
  kind,
  format,
  file: `${kind}.${format}`,
  durationS: 10,
  url: `/api/jobs/${JOB}/stems/${kind}.${format}`,
  peaksUrl: `/api/jobs/${JOB}/peaks/${kind}`,
});
const done = {
  id: JOB,
  filename: "clip10s.wav",
  status: "done",
  progress: 100,
  options: OPTIONS,
  createdAt: 1,
  processingS: 12.3,
  bpm: 120,
  key: "A minor",
  errorCode: null,
  errorMessage: null,
  stems: ["original", "vocals", "instrumental"].flatMap((k) =>
    k === "original" ? [stem(k)] : [stem(k), stem(k, "wav")],
  ),
};

async function openPlayer(page: Page) {
  await page.route(`**/api/jobs/${JOB}`, (r) => r.fulfill({ json: done }));
  await page.route(`**/api/jobs/${JOB}/peaks/*`, (r) => r.fulfill({ json: peaks }));
  await page.route(`**/api/jobs/${JOB}/stems/*.mp3`, (r) =>
    r.fulfill({ body: MP3, contentType: "audio/mpeg", headers: { "accept-ranges": "bytes" } }),
  );
  await page.goto(`/job/${JOB}`);
  await expect(page.getByTestId("stem-player")).toBeVisible();
  // wait until every lane has decoded (no loading spinners)
  await expect(page.getByLabel(/^Loading /)).toHaveCount(0, { timeout: 15_000 });
}

const time = async (page: Page) => {
  const [m, s] = (await page.getByTestId("timecode").textContent())!.split(":");
  return Number(m) * 60 + Number(s);
};
const lane = (page: Page, kind: string) => page.getByTestId(`lane-${kind}`).locator("canvas");
const clickAt = async (page: Page, kind: string, frac: number) => {
  const box = (await lane(page, kind).boundingBox())!;
  await page.mouse.click(box.x + box.width * frac, box.y + box.height / 2);
};

test.describe("drum parts", () => {
  test("show up as their own lanes between Drums and Bass, in the drum colours", async ({
    page,
  }) => {
    const kinds = ["original", "vocals", "instrumental", "drums", "kick", "snare", "hihat"];
    const job = {
      ...done,
      options: { ...OPTIONS, stems: 4, split_drums: true },
      stems: kinds.flatMap((k) => (k === "original" ? [stem(k)] : [stem(k), stem(k, "wav")])),
    };
    await page.route(`**/api/jobs/${JOB}`, (r) => r.fulfill({ json: job }));
    await page.route(`**/api/jobs/${JOB}/peaks/*`, (r) => r.fulfill({ json: peaks }));
    await page.route(`**/api/jobs/${JOB}/stems/*.mp3`, (r) =>
      r.fulfill({ body: MP3, contentType: "audio/mpeg" }),
    );
    await page.goto(`/job/${JOB}`);
    await expect(page.getByTestId("stem-player")).toBeVisible();
    for (const k of ["drums", "kick", "snare", "hihat"])
      await expect(page.getByTestId(`lane-${k}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Solo Hi-hat" })).toBeVisible();
    await expect(page.getByText("drum split")).toBeVisible(); // option chip in the header
    const order = await page
      .locator('[data-testid^="lane-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    expect(order.indexOf("lane-kick")).toBeGreaterThan(order.indexOf("lane-drums"));
    expect(order.indexOf("lane-hihat")).toBeGreaterThan(order.indexOf("lane-snare"));
  });
});

test.describe("stem player", () => {
  test("shows header facts and one lane per stem; original starts muted", async ({ page }) => {
    await openPlayer(page);
    await expect(page.getByText("120 BPM")).toBeVisible();
    await expect(page.getByText("processed in 12 s")).toBeVisible();
    for (const k of ["original", "vocals", "instrumental"])
      await expect(page.getByTestId(`lane-${k}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Mute Original" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("button", { name: "Mute Vocals" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  test("space plays and pauses; timecode advances then freezes", async ({ page }) => {
    await openPlayer(page);
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await page.waitForTimeout(1500);
    const t = await time(page);
    expect(t).toBeGreaterThan(1.0);
    expect(t).toBeLessThan(2.2);
    await page.keyboard.press("Space");
    const frozen = await time(page);
    await page.waitForTimeout(600);
    expect(await time(page)).toBe(frozen);
    await expect(page.getByTestId("announcer")).toHaveText("Paused");
  });

  test("click seeks; arrow keys and Home/End jump", async ({ page }) => {
    await openPlayer(page);
    await clickAt(page, "vocals", 0.5);
    expect(await time(page)).toBeCloseTo(5, 0);
    await page.keyboard.press("ArrowRight");
    expect(await time(page)).toBeCloseTo(10, 0);
    await page.keyboard.press("Home");
    expect(await time(page)).toBe(0);
    await page.keyboard.press("ArrowLeft");
    expect(await time(page)).toBe(0); // clamped
  });

  test("dragging sets a loop; playback stays inside it", async ({ page }) => {
    await openPlayer(page);
    const box = (await lane(page, "vocals").boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.3, y, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Clear loop region" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Loop", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.keyboard.press("Space"); // starts at 0 → plays on to the loop and wraps inside [2,3]
    const samples: number[] = [];
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(500);
      samples.push(await time(page));
    }
    const tail = samples.slice(5); // after it has had time to reach the loop
    expect(Math.min(...tail)).toBeGreaterThanOrEqual(1.9);
    expect(Math.max(...tail)).toBeLessThanOrEqual(3.1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Clear loop region" })).toHaveCount(0);
  });

  test("mute/solo toggle state and keep other lanes", async ({ page }) => {
    await openPlayer(page);
    await page.getByRole("button", { name: "Solo Vocals" }).click();
    await expect(page.getByRole("button", { name: "Solo Vocals" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Mute Instrumental" }).click();
    await expect(page.getByRole("button", { name: "Mute Instrumental" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("A/B: number keys switch source at the same position", async ({ page }) => {
    await openPlayer(page);
    await page.keyboard.press("a");
    await expect(page.getByTestId("ab-view")).toBeVisible();
    await page.keyboard.press("1");
    await expect(page.getByRole("radio", { name: /Original/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.keyboard.press("Space");
    await page.waitForTimeout(1200);
    const before = await time(page);
    await page.keyboard.press("2");
    await expect(page.getByRole("radio", { name: /Vocals/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    const after = await time(page);
    expect(Math.abs(after - before)).toBeLessThan(0.25); // no jump, no restart
    expect(await time(page)).toBeGreaterThan(before - 0.05);
    await expect(page.getByTestId("announcer")).toHaveText("Source: Vocals");
    await page.keyboard.press("a");
    await expect(page.getByTestId("ab-view")).toHaveCount(0);
  });

  test("zoom and shortcuts overlay", async ({ page }) => {
    await openPlayer(page);
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.getByTestId("announcer")).toHaveText("Zoom 2×");
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect(page.getByRole("button", { name: "Zoom out" })).toBeDisabled();
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("lane downloads offer MP3 and WAV; originals only MP3", async ({ page }) => {
    await openPlayer(page);
    await page.getByRole("button", { name: "Download Vocals" }).click();
    await expect(page.getByRole("menuitem", { name: "WAV 24-bit" })).toHaveAttribute(
      "href",
      `/api/jobs/${JOB}/stems/vocals.wav`,
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Download Original" }).click();
    await expect(page.getByRole("menuitem", { name: "WAV 24-bit" })).toHaveCount(0);
  });

  test("engine position tracks the audio clock across seeks (no drift)", async ({ page }) => {
    await openPlayer(page);
    const sample = () =>
      page.evaluate(() => {
        const e = (
          window as unknown as {
            __stemEngine: { getPosition(): number; ctx: { currentTime: number } };
          }
        ).__stemEngine;
        return { pos: e.getPosition(), clock: e.ctx.currentTime };
      });
    await page.keyboard.press("Space");
    await page.waitForTimeout(800);
    for (const target of [2, 6, 1]) {
      await clickAt(page, "instrumental", target / 10);
      await page.waitForTimeout(400); // lead-in for the restarted sources
      const a = await sample();
      await page.waitForTimeout(1500);
      const b = await sample();
      expect(Math.abs(b.pos - a.pos - (b.clock - a.clock))).toBeLessThan(0.02);
    }
  });

  test("a lane that fails to load shows a retry and the rest still play", async ({ page }) => {
    await page.route(`**/api/jobs/${JOB}`, (r) => r.fulfill({ json: done }));
    await page.route(`**/api/jobs/${JOB}/peaks/*`, (r) => r.fulfill({ json: peaks }));
    let failed = true;
    await page.route(`**/api/jobs/${JOB}/stems/*.mp3`, (r) => {
      if (r.request().url().includes("instrumental") && failed)
        return r.fulfill({ status: 502, json: { error: "x" } });
      return r.fulfill({ body: MP3, contentType: "audio/mpeg" });
    });
    await page.goto(`/job/${JOB}`);
    await expect(page.getByRole("button", { name: "Retry loading Instrumental" })).toBeVisible({
      timeout: 15_000,
    });
    await page.keyboard.press("Space");
    await page.waitForTimeout(800);
    expect(await time(page)).toBeGreaterThan(0.4);
    failed = false;
    await page.getByRole("button", { name: "Retry loading Instrumental" }).click();
    await expect(page.getByRole("button", { name: "Retry loading Instrumental" })).toHaveCount(0, {
      timeout: 15_000,
    });
  });

  test("no horizontal overflow and transport stays reachable", async ({ page }) => {
    await openPlayer(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page.getByRole("button", { name: "Play" })).toBeInViewport();
  });
});
