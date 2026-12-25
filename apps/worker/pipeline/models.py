"""Single place to swap models. Filenames verified against `audio-separator --list_models`
(v0.49.1). Output-label → role maps come from real runs (see tests/test_model_mapping.py)."""

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class ModelSpec:
    filename: str
    # lower-cased label inside "_(Label)_" of the output filename → our role name
    roles: dict[str, str]


VOCALS_2STEM = ModelSpec(
    "model_bs_roformer_ep_317_sdr_12.9755.ckpt",
    {"vocals": "vocals", "instrumental": "instrumental"},
)
VOCALS_MEL = ModelSpec(
    "vocals_mel_band_roformer.ckpt",
    # verified on a real run: this model labels the non-vocal stem "other", not "Instrumental"
    {"vocals": "vocals", "other": "instrumental"},
)
DEMUCS_4 = ModelSpec(
    "htdemucs_ft.yaml",
    {"vocals": "vocals", "drums": "drums", "bass": "bass", "other": "other"},
)
DEMUCS_6 = ModelSpec(
    "htdemucs_6s.yaml",
    {
        "vocals": "vocals",
        "drums": "drums",
        "bass": "bass",
        "other": "other",
        "guitar": "guitar",
        "piano": "piano",
    },
)
# Verified on a real drum stem: six outputs named kick, snare, toms, hh, ride, crash.
DRUMSEP = ModelSpec(
    "MDX23C-DrumSep-aufr33-jarredou.ckpt",
    {"kick": "kick", "snare": "snare", "toms": "toms", "hh": "hihat", "ride": "ride", "crash": "crash"},
)
DEREVERB = ModelSpec("UVR-DeEcho-DeReverb.pth", {"no reverb": "clean", "reverb": "removed"})
DENOISE = ModelSpec("UVR-DeNoise-Lite.pth", {"no noise": "clean", "noise": "removed"})
KARAOKE = ModelSpec(
    "mel_band_roformer_karaoke_aufr33_viperx_sdr_10.1956.ckpt",
    {"vocals": "lead", "instrumental": "backing"},
)

LABEL_RE = re.compile(r"_\(([^)]+)\)_")


def label_of(output_name: str) -> str | None:
    """'song_(Vocals)_model.wav' -> 'vocals'."""
    m = LABEL_RE.search(output_name)
    return m.group(1).strip().lower() if m else None
