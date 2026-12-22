import importlib.util
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("identify_poc", Path(__file__).parent.parent / "eval" / "identify_poc.py")
poc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(poc)


def test_windows_are_5s_and_a_short_tail_is_dropped() -> None:
    w = poc.windows(np.ones(13 * 100, dtype="float32"), 100)  # 13 s at sr=100: 5 + 5 + 3
    assert [t for t, _ in w] == [0.0, 5.0, 10.0] and len(w[2][1]) == 300  # 3 s tail >= half a window: kept
    assert len(poc.windows(np.ones(12 * 100, dtype="float32"), 100)) == 2  # 2 s tail < half a window: dropped


def test_silence_is_detected() -> None:
    assert poc.is_silent(np.zeros(1000, dtype="float32"))
    assert not poc.is_silent(0.1 * np.ones(1000, dtype="float32"))


def test_merging_joins_only_touching_windows_of_the_same_label() -> None:
    wins = [(0, 5, "drum kit", 0.8), (5, 10, "drum kit", 0.6), (10, 15, "shaker", 0.7), (20, 25, "drum kit", 0.9)]
    segs = poc.merge_segments(wins, "drums")
    assert [(s.label, s.start_s, s.end_s) for s in segs] == [
        ("drum kit", 0, 10),
        ("shaker", 10, 15),
        ("drum kit", 20, 25),
    ]
    assert abs(segs[0].score - 0.7) < 1e-9  # mean of 0.8 and 0.6


def test_a_silent_gap_breaks_a_segment() -> None:
    # window 5-10 was silent and skipped upstream, so 0-5 and 10-15 must not be glued together
    segs = poc.merge_segments([(0, 5, "organ", 0.9), (10, 15, "organ", 0.9)], "other")
    assert len(segs) == 2


def test_flickers_under_the_minimum_are_ignored() -> None:
    segs = poc.merge_segments([(0, 5, "organ", 0.9), (5, 10, "strings", 0.9), (10, 15, "strings", 0.9)], "other")
    assert poc.detected_labels(segs, min_seconds=10) == {"strings"}


def test_scoring_and_summary() -> None:
    r = poc.score_song({"drum kit", "electric bass", "acoustic piano"}, {"drum kit", "electric bass", "organ"})
    assert r == {"hits": ["drum kit", "electric bass"], "misses": ["acoustic piano"], "false_alarms": ["organ"]}
    s = poc.summarise([r])
    assert abs(s["precision"] - 2 / 3) < 1e-9 and abs(s["recall"] - 2 / 3) < 1e-9
    assert poc.summarise([])["precision"] == 0.0


def test_label_sets_match_the_spec() -> None:
    assert set(poc.LABELS) == {"drums", "bass", "guitar", "piano", "other"}
    assert "log drum" in poc.LABELS["bass"] and len(poc.ALL_LABELS) == len(set(poc.ALL_LABELS))


def test_collapsed_embeddings_are_detected() -> None:
    same = np.tile(np.array([[0.2, 0.9, 0.1]]), (4, 1))
    assert poc.embeddings_collapsed(same)  # what laion/larger_clap_music produced: every prompt identical
    spread = np.array([[1.0, 0, 0], [0, 1.0, 0], [0.1, 0.1, 1.0]])
    assert not poc.embeddings_collapsed(spread)
