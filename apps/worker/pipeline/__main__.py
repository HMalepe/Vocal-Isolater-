"""CLI: python -m pipeline song.mp3 --polish studio --split-lead --stems 2 [--out ./out]"""

import argparse
import json
import logging
import shutil
import sys
import tempfile
from pathlib import Path

from .errors import PipelineError
from .options import JobOptions
from .run import run_pipeline


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="pipeline")
    p.add_argument("input", type=Path)
    p.add_argument("--mode", choices=["vocals", "instrumental", "both"], default="both")
    p.add_argument("--polish", choices=["off", "light", "studio"], default="off")
    p.add_argument("--split-lead", action="store_true")
    p.add_argument("--stems", type=int, choices=[2, 4, 6], default=2)
    p.add_argument("--quality", choices=["standard", "max"], default="standard")
    p.add_argument("--out", type=Path, default=Path("out"))
    a = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    options = JobOptions(mode=a.mode, polish=a.polish, split_lead=a.split_lead, stems=a.stems, quality=a.quality)
    work = Path(tempfile.mkdtemp(prefix="stemcraft-"))
    try:
        result = run_pipeline(
            a.input,
            work,
            options,
            on_progress=lambda s, pct: print(f"[{pct:3d}%] {s}", file=sys.stderr),
        )
    except PipelineError as e:
        print(f"{e.code}: {e.user_message}", file=sys.stderr)
        return 2
    a.out.mkdir(parents=True, exist_ok=True)
    shutil.copytree(work / "out", a.out, dirs_exist_ok=True)
    (a.out / "result.json").write_text(json.dumps(result.to_json(), indent=2))
    print(f"\nBPM {result.bpm} · key {result.key}")
    print("Stage timings (s):", ", ".join(f"{k}={v}" for k, v in result.timings.items()))
    print(f"Wrote {len(result.stems)} files to {a.out}/")
    shutil.rmtree(work, ignore_errors=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
