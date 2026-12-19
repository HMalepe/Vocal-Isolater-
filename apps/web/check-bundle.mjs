// Fails if the worker secret or URL leaked into anything the browser can download.
// Usage (after `next build`): WORKER_SECRET=... MODAL_BASE_URL=... node scripts-check-bundle.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const needles = [process.env.WORKER_SECRET, process.env.MODAL_BASE_URL].filter(
  (v) => v && v.length >= 8,
);
if (needles.length === 0) {
  console.error("Set WORKER_SECRET and MODAL_BASE_URL so there is something to look for.");
  process.exit(2);
}
const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const publicDirs = [".next/static", "public"];
const hits = [];
for (const dir of publicDirs) {
  try {
    for (const f of walk(dir)) {
      const text = readFileSync(f, "utf8");
      for (const n of needles) if (text.includes(n)) hits.push(`${f} contains a server-only value`);
    }
  } catch {}
}
if (hits.length) {
  console.error(hits.join("\n"));
  process.exit(1);
}
console.log(
  `bundle clean: checked ${publicDirs.join(", ")} for ${needles.length} server-only values`,
);
