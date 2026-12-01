"""Run every preset over eval/clips/*, build a static A/B page + timings.csv in eval/out/."""

import csv
import html
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pipeline.errors import PipelineError  # noqa: E402
from pipeline.options import JobOptions  # noqa: E402
from pipeline.run import run_pipeline  # noqa: E402

HERE = Path(__file__).parent
CLIPS = HERE / "clips"
OUT = HERE / "out"
EXTS = {".wav", ".mp3", ".flac", ".m4a", ".ogg"}

PRESETS = {
    "polish-off": JobOptions(polish="off"),
    "polish-light": JobOptions(polish="light"),
    "polish-studio": JobOptions(polish="studio"),
    "studio+split": JobOptions(polish="studio", split_lead=True),
}


def main() -> int:
    clips = sorted(p for p in CLIPS.glob("*") if p.suffix.lower() in EXTS)
    if not clips:
        print(f"No clips found in {CLIPS}. Add some audio you own and re-run.")
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []
    sections: list[str] = []
    for clip in clips:
        cards = [
            f"<h2>{html.escape(clip.name)}</h2>",
            f'<p>Original<br><audio controls preload="none" src="../clips/{html.escape(clip.name)}"></audio></p>',
        ]
        for name, opts in PRESETS.items():
            dest = OUT / clip.stem / name
            try:
                with tempfile.TemporaryDirectory() as work:
                    res = run_pipeline(clip, Path(work), opts)
                    dest.mkdir(parents=True, exist_ok=True)
                    for s in res.stems:
                        if s["format"] == "mp3":
                            (dest / f"{s['kind']}.mp3").write_bytes(Path(s["path"]).read_bytes())
                rows.append(
                    {
                        "clip": clip.name,
                        "preset": name,
                        **res.timings,
                        "total": round(sum(res.timings.values()), 2),
                    }
                )
                players = "".join(
                    f'<div><small>{k}</small><br><audio controls preload="none" src="{clip.stem}/{name}/{k}.mp3"></audio></div>'
                    for k in sorted(p.stem for p in dest.glob("*.mp3"))
                )
                cards.append(f"<details open><summary>{name}</summary><div class='row'>{players}</div></details>")
            except PipelineError as e:
                rows.append({"clip": clip.name, "preset": name, "error": e.code})
                cards.append(f"<p>{name}: failed ({e.code})</p>")
        sections.append("\n".join(cards))
    fields = sorted({k for r in rows for k in r}, key=lambda k: (k not in ("clip", "preset"), k))
    with (OUT / "timings.csv").open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    (OUT / "index.html").write_text(
        "<!doctype html><meta charset=utf-8><title>Stemcraft eval</title>"
        "<style>body{background:#07080b;color:#edeff5;font:15px system-ui;max-width:1100px;margin:2rem auto;padding:0 1rem}"
        ".row{display:flex;flex-wrap:wrap;gap:1rem}small{color:#8b93a7}summary{cursor:pointer;margin:.5rem 0}</style>"
        "<h1>Stemcraft listening eval</h1>" + "\n".join(sections)
    )
    print(f"Wrote {OUT / 'index.html'} and {OUT / 'timings.csv'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
