"""Cached audio-separator instances + stem-name mapping from real output filenames."""

import os
import shutil
from collections import OrderedDict
from pathlib import Path

from .errors import ModelError
from .models import ModelSpec, label_of

MODEL_DIR = os.environ.get("STEMCRAFT_MODEL_DIR", "/tmp/audio-separator-models")
# Speed knobs, set via the Modal secret (no redeploy of code needed). Defaults = library defaults.
#   STEMCRAFT_AUTOCAST=1   half-precision maths on GPU: usually much faster, tiny audio differences
#   STEMCRAFT_OVERLAP=2    fewer overlapping windows for Roformer models: faster, slightly rougher seams
AUTOCAST = os.environ.get("STEMCRAFT_AUTOCAST", "0") == "1"
OVERLAP = int(os.environ["STEMCRAFT_OVERLAP"]) if os.environ.get("STEMCRAFT_OVERLAP") else None
MAX_CACHED = 2  # keep GPU memory bounded: at most two models resident

_cache: "OrderedDict[str, object]" = OrderedDict()


def _get(model: ModelSpec, scratch: Path):
    from audio_separator.separator import Separator  # heavy import, keep lazy

    key = model.filename
    if key in _cache:
        _cache.move_to_end(key)
        sep = _cache[key]
        # The loaded model copies output_dir when it loads, so a reused separator must be re-pointed at
        # this job's folder on BOTH objects, or stems land in the previous (already deleted) job's folder.
        sep.output_dir = str(scratch)  # type: ignore[attr-defined]
        inner = getattr(sep, "model_instance", None)
        if inner is not None:
            inner.output_dir = str(scratch)
        return sep
    sep = Separator(
        output_dir=str(scratch),
        output_format="WAV",
        model_file_dir=MODEL_DIR,
        log_level=30,  # WARNING
        use_autocast=AUTOCAST,
        mdxc_params={
            "segment_size": 256,
            "override_model_segment_size": False,
            "batch_size": None,
            "overlap": OVERLAP,  # None = the model's own default
            "pitch_shift": 0,
        },
    )
    try:
        sep.load_model(model_filename=model.filename)
    except Exception as e:  # library raises bare Exceptions
        raise ModelError(f"could not load {model.filename}: {e}") from e
    _cache[key] = sep
    while len(_cache) > MAX_CACHED:
        _cache.popitem(last=False)
    return sep


def run_model(model: ModelSpec, input_path: Path, outdir: Path) -> dict[str, Path]:
    """Run one model; return {role: file} with files moved into `outdir`."""
    outdir.mkdir(parents=True, exist_ok=True)
    scratch = outdir / "_raw"
    scratch.mkdir(exist_ok=True)
    sep = _get(model, scratch)
    try:
        produced = sep.separate(str(input_path))  # type: ignore[attr-defined]
    except Exception as e:
        raise ModelError(f"{model.filename} failed: {e}") from e
    return map_outputs(model, produced, scratch, outdir)


def map_outputs(model: ModelSpec, produced: list[str], scratch: Path, outdir: Path) -> dict[str, Path]:
    roles: dict[str, Path] = {}
    for name in produced:
        src = Path(name) if Path(name).is_absolute() else scratch / Path(name).name
        label = label_of(src.name)
        role = model.roles.get(label) if label else None
        if role is None:
            raise ModelError(f"unexpected output '{src.name}' from {model.filename}; update models.py")
        dst = outdir / f"{role}{src.suffix}"
        shutil.move(str(src), dst)
        roles[role] = dst
    missing = set(model.roles.values()) - set(roles)
    if missing:
        raise ModelError(f"{model.filename} did not produce {sorted(missing)}")
    return roles
