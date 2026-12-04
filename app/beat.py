"""Find the beat of whatever is playing, so Bolt can dance in time.

While music plays, a thread reads the speaker's peak meter (Windows audio endpoint, via pycaw)
50 times a second, picks out onsets (sudden jumps in loudness), and estimates the tempo from the
gaps between them. Every couple of seconds it publishes a small ``beat`` event with the tempo and
the time of the last beat; the pet keeps time on its own from there. No audio is recorded or
stored: only one loudness number at a time is read, and it is thrown away after the estimate.
When nothing plays, the thread just waits.
"""
from __future__ import annotations

import math
import threading
import time
from collections import deque
from typing import Callable, Deque, List, Optional, Tuple

SAMPLE_HZ = 50
MIN_BPM = 70.0
MAX_BPM = 180.0
WINDOW_S = 8.0
PUBLISH_EVERY_S = 2.0


def estimate_bpm(onsets: List[float]) -> Optional[float]:
    """Tempo (beats per minute) from onset times in seconds, or None if there's no clear beat.

    Each gap between nearby onsets votes for a beat period; gaps that are 2, 3 or 4 beats long
    vote too (divided down), so missed beats don't throw it off. Periods are folded into
    MIN_BPM..MAX_BPM so double/half-time readings land on one tempo.
    """
    if len(onsets) < 6:
        return None
    lo, hi = 60.0 / MAX_BPM, 60.0 / MIN_BPM
    votes: dict[int, float] = {}
    for i, a in enumerate(onsets):
        for b in onsets[i + 1:i + 6]:
            gap = b - a
            if gap <= 0:
                continue
            for n in (1, 2, 3, 4):
                p = gap / n
                while p < lo:
                    p *= 2
                while p > hi:
                    p /= 2
                if lo <= p <= hi:
                    key = round(p * 100)  # 10 ms bins
                    votes[key] = votes.get(key, 0.0) + 1.0 / n
    if not votes:
        return None
    # Smooth over neighbouring bins, then take the strongest period.
    best_key, best = None, 0.0
    for k in votes:
        score = votes[k] + 0.5 * (votes.get(k - 1, 0.0) + votes.get(k + 1, 0.0))
        if score > best:
            best_key, best = k, score
    total = sum(votes.values())
    if best_key is None or best < 0.15 * total:
        return None
    # Refine with the weighted mean of the winning bin and its neighbours.
    keys = [best_key - 1, best_key, best_key + 1]
    w = [votes.get(k, 0.0) for k in keys]
    period = sum(k * x for k, x in zip(keys, w)) / (100.0 * sum(w))
    return round(60.0 / period, 1)


class OnsetDetector:
    """Turns a stream of loudness levels (0..1) into onset times."""

    def __init__(self, refractory_s: float = 0.22) -> None:
        self.refractory_s = refractory_s
        self._smooth = 0.0
        self._flux: Deque[float] = deque(maxlen=int(SAMPLE_HZ * 1.5))
        self._last_onset = -1e9

    def feed(self, level: float, t: float) -> bool:
        level = max(0.0, min(1.0, float(level)))
        flux = max(0.0, level - self._smooth)
        self._smooth = 0.6 * self._smooth + 0.4 * level
        hist = self._flux
        hit = False
        if len(hist) >= SAMPLE_HZ // 2:
            mean = sum(hist) / len(hist)
            var = sum((x - mean) ** 2 for x in hist) / len(hist)
            threshold = mean + 1.5 * math.sqrt(var)
            if flux > threshold and flux > 0.02 and t - self._last_onset >= self.refractory_s:
                self._last_onset = t
                hit = True
        hist.append(flux)
        return hit


class TempoTracker:
    """Onsets in, (bpm, time of the last beat) out."""

    def __init__(self) -> None:
        self.detector = OnsetDetector()
        self.onsets: Deque[float] = deque()

    def feed(self, level: float, t: float) -> None:
        if self.detector.feed(level, t):
            self.onsets.append(t)
        while self.onsets and t - self.onsets[0] > WINDOW_S:
            self.onsets.popleft()

    def estimate(self) -> Optional[Tuple[float, float]]:
        bpm = estimate_bpm(list(self.onsets))
        if bpm is None or not self.onsets:
            return None
        return bpm, self.onsets[-1]

    def reset(self) -> None:
        self.__init__()


# ── The sampler thread ──────────────────────────────────────────────────────────────────────

_playing = threading.Event()
_started = False
_lock = threading.Lock()


def set_playing(playing: bool) -> None:
    """Called by the media watcher: sample only while something is actually playing."""
    if playing:
        _playing.set()
    else:
        _playing.clear()


def _open_meter():
    import comtypes
    from comtypes import CLSCTX_ALL
    from ctypes import POINTER, cast
    from pycaw.pycaw import AudioUtilities, IAudioMeterInformation

    try:
        comtypes.CoInitialize()
    except OSError:
        pass
    dev = AudioUtilities.GetSpeakers()
    if dev is None:
        return None
    raw = getattr(dev, "_dev", dev)  # newer pycaw wraps the IMMDevice
    iface = raw.Activate(IAudioMeterInformation._iid_, CLSCTX_ALL, None)
    return cast(iface, POINTER(IAudioMeterInformation))


def start_beat_watcher(publish: Callable[[dict], None], meter_factory: Callable = _open_meter) -> None:
    """Start the sampler once. ``publish`` gets {"bpm": float, "beatAt": epoch ms} or {"bpm": 0}."""
    global _started
    with _lock:
        if _started:
            return
        _started = True

    def _run() -> None:
        meter = None
        tracker = TempoTracker()
        sent_bpm = 0.0
        last_pub = 0.0
        step = 1.0 / SAMPLE_HZ
        while True:
            if not _playing.wait(timeout=5.0):
                if sent_bpm:
                    publish({"bpm": 0})
                    sent_bpm = 0.0
                tracker.reset()
                continue
            if meter is None:
                try:
                    meter = meter_factory()
                except Exception:
                    meter = None
                if meter is None:
                    time.sleep(10.0)  # no speaker endpoint (or no pycaw): try again later
                    continue
            mono = time.monotonic()
            try:
                level = float(meter.GetPeakValue())
            except Exception:
                meter = None  # default device changed: reopen
                continue
            tracker.feed(level, mono)
            if mono - last_pub >= PUBLISH_EVERY_S:
                last_pub = mono
                est = tracker.estimate()
                if est:
                    bpm, beat_mono = est
                    beat_at_ms = int((time.time() - (mono - beat_mono)) * 1000)
                    publish({"bpm": bpm, "beatAt": beat_at_ms})
                    sent_bpm = bpm
                elif sent_bpm:
                    publish({"bpm": 0})
                    sent_bpm = 0.0
            time.sleep(max(0.0, step - (time.monotonic() - mono)))

    threading.Thread(target=_run, daemon=True, name="beat-watcher").start()
