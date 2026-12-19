from pipeline.progress import ProgressTracker


def test_weights_cover_100_and_are_monotonic() -> None:
    events: list[tuple[str, int]] = []
    t = ProgressTracker(["ingest", "separate", "encode"], lambda s, p: events.append((s, p)))
    for stage in ["ingest", "separate", "encode"]:
        t.begin(stage)
        t.update(stage, 0.5)
        t.update(stage, 1.0)
    t.done()
    values = [p for _, p in events]
    assert values == sorted(values)
    assert events[-1] == ("done", 100)
    # separate gets 50/65 of the span, starting after ingest's 5/65
    assert ("separating", 8) in events


def test_clamps_fraction() -> None:
    events: list[tuple[str, int]] = []
    t = ProgressTracker(["ingest"], lambda s, p: events.append((s, p)))
    t.update("ingest", 5)
    assert events == [("downloading", 100)]
