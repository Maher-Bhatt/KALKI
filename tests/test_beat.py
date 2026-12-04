"""Beat tracking for Bolt's dance: tempo from a loudness stream, no audio device needed."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import random  # noqa: E402
import threading  # noqa: E402
import time  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import beat  # noqa: E402


def _song(bpm, seconds=8.0, skip=(), seed=1, noise=0.05):
    """Peak-meter readings at SAMPLE_HZ: a kick on every beat that decays, over a noisy bed."""
    rnd = random.Random(seed)
    period = 60.0 / bpm
    out = []
    n = int(seconds * beat.SAMPLE_HZ)
    for i in range(n):
        t = i / beat.SAMPLE_HZ
        k = int(t / period)
        since = t - k * period
        kick = 0.0 if k in skip else 0.75 * (0.35 ** (since / 0.05))
        out.append((min(1.0, 0.15 + kick + rnd.uniform(-noise, noise)), t))
    return out


def _track(samples):
    tr = beat.TempoTracker()
    for level, t in samples:
        tr.feed(level, t)
    return tr.estimate()


def test_finds_common_tempos():
    for bpm in (90, 100, 120, 128, 140):
        est = _track(_song(bpm, seed=bpm))
        assert est is not None, bpm
        assert abs(est[0] - bpm) <= 3, (bpm, est)


def test_missed_beats_do_not_change_the_tempo():
    est = _track(_song(120, skip={3, 7, 8, 12}))
    assert est and abs(est[0] - 120) <= 3


def test_last_beat_time_is_recent():
    samples = _song(120)
    est = _track(samples)
    assert est and samples[-1][1] - est[1] <= 0.6


def test_no_beat_in_steady_sound_or_silence():
    rnd = random.Random(7)
    hum = [(0.3 + rnd.uniform(-0.01, 0.01), i / beat.SAMPLE_HZ) for i in range(400)]
    assert _track(hum) is None
    assert _track([(0.0, i / beat.SAMPLE_HZ) for i in range(400)]) is None
    assert beat.estimate_bpm([0.0, 0.5, 1.0]) is None


def test_watcher_publishes_tempo_then_zero_when_music_stops(monkeypatch):
    samples = iter(_song(120, seconds=60))

    class FakeMeter:
        def GetPeakValue(self):
            return next(samples)[0]

    got = []
    monkeypatch.setattr(beat, "PUBLISH_EVERY_S", 0.05)
    monkeypatch.setattr(beat, "_started", False)
    # Feed faster than real time: the tracker uses its own clock, so fake one in step.
    clock = {"t": 1000.0}

    def fake_mono():
        clock["t"] += 1.0 / beat.SAMPLE_HZ
        return clock["t"]

    monkeypatch.setattr(beat.time, "monotonic", fake_mono)
    monkeypatch.setattr(beat.time, "sleep", lambda s: None)
    beat.set_playing(True)
    beat.start_beat_watcher(got.append, meter_factory=FakeMeter)
    deadline = time.time() + 5
    while time.time() < deadline and not any(e.get("bpm") for e in got):
        threading.Event().wait(0.02)
    assert any(abs(e.get("bpm", 0) - 120) <= 3 and e.get("beatAt") for e in got), got[-3:]
    beat.set_playing(False)
    deadline = time.time() + 8
    while time.time() < deadline and got[-1].get("bpm") != 0:
        threading.Event().wait(0.05)
    assert got[-1] == {"bpm": 0}
