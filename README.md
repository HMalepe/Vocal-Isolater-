# Stemcraft

A personal web tool that isolates vocals and instrumentals (and drums / bass / guitar / piano) from
a song with state-of-the-art open models, then lets you A/B the results in a pro-style waveform player.

- **No accounts, no sign-in, no database.** One owner.
- **Web:** Next.js 15 on Vercel (or locally). **GPU worker:** Python on [Modal](https://modal.com) (A10G).
- Stems and job state live on Modal (a volume + a key-value store) and are deleted after 30 days.

```
Browser ──upload (signed, direct)──────────────▶ Modal worker (GPU)  ◀── Next.js API routes (signs + proxies)
   ▲                                              └ volume: audio, stems     ▲
   └──────────── stems / zip / status ───────────────────────────────────────┘
```

Read `docs/ARCHITECTURE.md` for the details and `docs/AUDIO_PIPELINE.md` for the models.

---

## 1. Try it locally (no GPU, no accounts) — 2 minutes

Uses a **fake** pipeline (ffmpeg filters instead of models) so you can use the whole UI.

```bash
pnpm install
cd apps/worker && uv sync --python 3.11 && cd ../..
# generate a secret and share it between the two processes
SECRET=$(openssl rand -hex 32)
printf "MODAL_BASE_URL=http://127.0.0.1:8787\nWORKER_SECRET=$SECRET\n" > apps/web/.env.local

# terminal 1 — fake worker
cd apps/worker && WORKER_SECRET=$SECRET .venv/bin/python scripts/local_server.py
# terminal 2 — web
pnpm dev            # http://localhost:3000
```

## 2. Deploy the real thing

You need: a [Modal](https://modal.com) account (free monthly credit), [uv](https://docs.astral.sh/uv/), Node 20+ and pnpm. Vercel is optional.

### A. The GPU worker (Modal)

```bash
cd apps/worker
uv sync --python 3.11
uv run modal token new                       # log in once

SECRET=$(openssl rand -hex 32); echo "WORKER_SECRET=$SECRET"   # keep this: the web app needs it too
uv run modal secret create stemcraft-worker \
  WORKER_SECRET=$SECRET \
  ALLOWED_ORIGINS=http://localhost:3000     # add your Vercel URL later (step C)

make setup      # one-time: downloads every model into a volume (several GB, ~10 min)
make deploy     # prints the web URL, e.g. https://you--stemcraft-web.modal.run
make smoke FILE=/path/to/song.mp3     # needs MODAL_BASE_URL + WORKER_SECRET in your shell; prints cold vs warm timings
```

### B. The web app

Local (simplest, no upload limits):

```bash
printf "MODAL_BASE_URL=<url from make deploy>\nWORKER_SECRET=$SECRET\n" > apps/web/.env.local
pnpm dev     # or: pnpm build && pnpm --filter @stemcraft/web start
```

On Vercel:

1. Import the repo. **Root Directory: `apps/web`** (keep "Include source files outside the Root Directory" on).
2. Environment variables: `MODAL_BASE_URL`, `WORKER_SECRET`, and **`SITE_PASSWORD`** (see Security).
3. Deploy, then do step C.

### C. Let the browser upload to the worker (CORS)

Uploads go **browser → worker directly** because Vercel rejects request bodies over 4.5 MB. Tell the
worker which origin may do that, then redeploy it:

```bash
cd apps/worker
uv run modal secret create stemcraft-worker --force \
  WORKER_SECRET=$SECRET \
  ALLOWED_ORIGINS=https://<your-app>.vercel.app,http://localhost:3000
make deploy
```

## Environment variables

| Where                           | Name              | Purpose                                                                |
| ------------------------------- | ----------------- | ---------------------------------------------------------------------- |
| web                             | `MODAL_BASE_URL`  | URL printed by `modal deploy` (no trailing slash)                      |
| web                             | `WORKER_SECRET`   | Shared HMAC secret, ≥16 chars. Server-only; never in the client bundle |
| web                             | `SITE_PASSWORD`   | _Optional._ Browser password prompt for the whole site                 |
| Modal secret `stemcraft-worker` | `WORKER_SECRET`   | Same value as above                                                    |
| Modal secret `stemcraft-worker` | `ALLOWED_ORIGINS` | Comma-separated browser origins allowed to upload                      |

## Security (read this before putting it on the internet)

There is no login, so **anyone who can open the site can run jobs on your GPU and spend your Modal credit.**
Pick one:

- **Set `SITE_PASSWORD`** — the browser asks for a password (any username) before anything loads, including the
  API. Works on every Vercel plan. This is a shared password, not an account system.
- Or keep the web app local (`pnpm dev`) and only deploy the worker.

Also: the worker rejects any request without a valid HMAC signature (5-minute window); the browser only ever
receives a short-lived signature for a single upload, never the secret; CORS is limited to `ALLOWED_ORIGINS`;
production sends a strict CSP. Only upload audio you have the rights to.

## Everyday commands

```bash
pnpm dev                 # web at :3000
pnpm lint && pnpm typecheck && pnpm test        # TypeScript
pnpm --filter @stemcraft/web e2e                # Playwright (mocked API; includes axe a11y audit)
cd apps/worker && make test && make lint        # Python
make eval                # listening A/B page over eval/clips/* (your own audio) — use this to judge model changes
```

CLI (no web, no Modal — runs the real models locally, slow without a GPU):
`cd apps/worker && uv sync --group ml && .venv/bin/python -m pipeline song.mp3 --polish studio --split-lead`

## Troubleshooting

| Symptom                               | Cause / fix                                                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| "Worker not configured"               | `MODAL_BASE_URL` / `WORKER_SECRET` missing in the web env                                                              |
| "The worker rejected our credentials" | The two `WORKER_SECRET` values differ — recreate the Modal secret and redeploy                                         |
| Upload fails instantly in the browser | The page's origin isn't in `ALLOWED_ORIGINS` (step C), or the CSP blocks the worker: rebuild with `MODAL_BASE_URL` set |
| Job sits on "Waiting for a GPU…"      | Cold start (first run after idle ≈ 30–60 s); anything longer than 30 min is auto-failed                                |
| Job failed with "took too long"       | Over the 15-min Modal limit / time budget — try a shorter track or fewer options                                       |
| Lead/backing sounds swapped           | The karaoke model's roles are assumed from its docs; check with `make eval` and swap in `pipeline/models.py`           |

## Known limits

- 15 min / 100 MB per track. Jobs and stems are deleted after 30 days.
- The real models were exercised on CPU for output-name mapping only; **audio quality and GPU timings are
  unmeasured** until you run `make smoke` / `make eval` on your own songs.
- Player is tested in Chromium; iOS Safari and screen-reader behaviour are implemented but not yet verified on devices.

## Speed tuning (optional)
Measured on an A10 with a 4:52 song: ~195 s to separate at default settings. Two switches live in the Modal secret
(re-create it with `--force`, repeating `WORKER_SECRET` and `ALLOWED_ORIGINS`):

| Variable | Effect |
|---|---|
| `STEMCRAFT_AUTOCAST=1` | half-precision GPU maths: usually much faster, tiny audio differences |
| `STEMCRAFT_OVERLAP=2` | fewer overlapping windows (the model default is 4): faster, slightly rougher seams |

Change one at a time, keep the old `smoke_vocals.mp3` (rename it) and compare by ear before keeping a setting.
