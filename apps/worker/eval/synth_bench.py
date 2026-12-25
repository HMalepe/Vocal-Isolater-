"""Ground-truth benchmark for the instrument-naming proof (and a data-generation test for training).

Composes small songs from General-MIDI instruments, renders EACH instrument on its own with FluidSynth
(so the exact stems are known), then mixes them. Writes eval/synth/<id>.wav, <id>/<role>.wav stems and
eval/songs_synth.csv in the format eval/identify_poc.py reads.

    apt-get install fluidsynth fluid-soundfont-gm      # or any GM .sf2 via --sf2
    .venv/bin/python eval/synth_bench.py
Not testable with GM sounds: "log drum", "slide guitar" (no matching instrument), so they are left out.
"""

import argparse
import csv
import subprocess
import tempfile
import time
from pathlib import Path

import numpy as np
import pretty_midi as pm
import soundfile as sf

BPM = 100
BARS = 30
BEAT = 60 / BPM
CHORDS = [(57, [0, 3, 7]), (53, [0, 4, 7]), (60, [0, 4, 7]), (55, [0, 4, 7])]  # Am F C G (root MIDI, intervals)
PENTA = [0, 3, 5, 7, 10]  # A minor pentatonic

# label -> (General-MIDI program, is_drum). Drum kits on channel 10: 0 Standard, 25 TR-808.
GM = {
    "drum kit": (0, True),
    "drum machine": (25, True),
    "shaker": (0, True),
    "congas": (0, True),
    "electric bass": (33, False),
    "synth bass": (38, False),
    "double bass": (32, False),
    "acoustic guitar": (25, False),
    "clean electric guitar": (27, False),
    "distorted electric guitar": (30, False),
    "acoustic piano": (0, False),
    "electric piano": (4, False),
    "strings": (48, False),
    "brass": (61, False),
    "saxophone": (65, False),
    "flute": (73, False),
    "synth pad": (88, False),
    "synth lead": (80, False),
    "organ": (16, False),
}
ROLE = {  # how each label plays
    "drum kit": "beat",
    "drum machine": "beat",
    "shaker": "shaker",
    "congas": "congas",
    "electric bass": "bass",
    "synth bass": "bass",
    "double bass": "bass",
    "acoustic guitar": "arp",
    "clean electric guitar": "arp",
    "distorted electric guitar": "chug",
    "acoustic piano": "comp",
    "electric piano": "comp",
    "organ": "pad",
    "strings": "pad",
    "synth pad": "pad",
    "brass": "stab",
    "saxophone": "lead",
    "flute": "lead",
    "synth lead": "lead",
}

SONGS = {
    "s01_pop_rock": ["drum kit", "electric bass", "distorted electric guitar", "acoustic piano"],
    "s02_ballad": ["acoustic piano", "acoustic guitar", "strings", "double bass"],
    "s03_hiphop": ["drum machine", "synth bass", "electric piano", "synth pad"],
    "s04_funk": ["drum kit", "electric bass", "clean electric guitar", "brass", "organ"],
    "s05_latin": ["congas", "shaker", "double bass", "acoustic guitar", "flute"],
    "s06_electronic": ["drum machine", "synth bass", "synth lead", "synth pad"],
    "s07_jazz": ["drum kit", "double bass", "acoustic piano", "saxophone"],
    "s08_orchestral_pop": ["strings", "brass", "acoustic piano", "drum kit", "electric bass"],
    "s09_gospel": ["organ", "acoustic piano", "drum kit", "electric bass", "clean electric guitar"],
    "s10_folk": ["acoustic guitar", "double bass", "flute", "shaker"],
}


def notes_for(label: str, rng: np.random.Generator) -> list[pm.Note]:
    role, out = ROLE[label], []

    def add(pitch: int, start: float, dur: float, vel: int) -> None:
        out.append(pm.Note(velocity=int(vel), pitch=int(pitch), start=start, end=start + dur))

    for bar in range(BARS):
        root, iv = CHORDS[bar % 4]
        t0 = bar * 4 * BEAT
        if role == "beat":
            for b in range(4):
                add(36 if b % 2 == 0 else 38, t0 + b * BEAT, 0.2, 100)
            for e in range(8):
                add(42, t0 + e * BEAT / 2, 0.1, 70)
        elif role == "shaker":
            for s in range(16):
                add(70, t0 + s * BEAT / 4, 0.08, 55 + 20 * (s % 2))
        elif role == "congas":
            for s, n in zip([0, 3, 6, 8, 11, 14], [63, 64, 63, 64, 63, 64], strict=True):
                add(n, t0 + s * BEAT / 4, 0.15, 90)
        elif role == "bass":
            for b in range(8):
                add(root - 24 + (7 if b % 4 == 3 else 0), t0 + b * BEAT / 2, 0.4 * BEAT, 100)
        elif role == "arp":
            for e in range(8):
                add(root - 12 + iv[e % 3] + (12 if e % 3 == 2 else 0), t0 + e * BEAT / 2, 0.45 * BEAT, 85)
        elif role == "chug":
            for e in range(8):
                for i in iv[:2]:
                    add(root - 12 + i, t0 + e * BEAT / 2, 0.4 * BEAT, 100)
        elif role == "comp":
            for b in range(0, 4, 2):
                for i in iv:
                    add(root + i, t0 + b * BEAT, 1.8 * BEAT, 80)
        elif role == "pad":
            for i in iv:
                add(root + i, t0, 3.9 * BEAT, 70)
        elif role == "stab":
            for b in (1, 3):
                for i in iv:
                    add(root + 12 + i, t0 + b * BEAT - 0.25 * BEAT, 0.5 * BEAT, 95)
        elif role == "lead":
            t = t0
            while t < t0 + 4 * BEAT - 1e-6:
                d = float(rng.choice([0.5, 1.0, 1.5])) * BEAT
                if rng.random() > 0.2:
                    add(root + 12 + int(rng.choice(PENTA)), t, d * 0.9, 90)
                t += d
    return out


def render(midi: pm.PrettyMIDI, sf2: Path, dst: Path) -> None:
    with tempfile.NamedTemporaryFile(suffix=".mid") as f:
        midi.write(f.name)
        subprocess.run(
            ["fluidsynth", "-ni", "-q", "-r", "44100", "-F", str(dst), str(sf2), f.name],
            check=True,
            capture_output=True,
        )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("eval/synth"))
    ap.add_argument("--sf2", type=Path, default=Path("/usr/share/sounds/sf2/FluidR3_GM.sf2"))
    ap.add_argument("--start", type=float, default=4.0)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    rows, audio_s, t_start = [], 0.0, time.perf_counter()
    for k, (sid, labels) in enumerate(SONGS.items()):
        rng = np.random.default_rng(100 + k)
        stems = {}
        for label in labels:
            prog, drum = GM[label]
            m = pm.PrettyMIDI(initial_tempo=BPM)
            inst = pm.Instrument(program=prog, is_drum=drum, name=label)
            inst.notes = notes_for(label, rng)
            m.instruments.append(inst)
            p = a.out / sid / f"{label.replace(' ', '_')}.wav"
            p.parent.mkdir(parents=True, exist_ok=True)
            render(m, a.sf2, p)
            stems[label] = sf.read(str(p), dtype="float32", always_2d=True)[0]
        n = min(len(s) for s in stems.values())
        gains = {lab: float(rng.uniform(0.6, 1.0)) for lab in labels}
        mix = sum(gains[lab] * s[:n] for lab, s in stems.items())
        mix = mix / max(1e-9, float(np.abs(mix).max())) * 0.9
        sf.write(str(a.out / f"{sid}.wav"), mix, 44100)
        audio_s += n / 44100 * (len(labels) + 1)  # stems + mixture
        rows.append({"file": str((a.out / f"{sid}.wav").resolve()), "start_s": a.start, "expected": ";".join(labels)})
    with (a.out.parent / "songs_synth.csv").open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["file", "start_s", "expected"])
        w.writeheader()
        w.writerows(rows)
    el = time.perf_counter() - t_start
    print(
        f"{len(SONGS)} songs, {audio_s / 60:.1f} min of audio rendered in {el:.0f}s "
        f"= {audio_s / el:.1f}x real time (single CPU thread, FluidSynth)"
    )


if __name__ == "__main__":
    main()
