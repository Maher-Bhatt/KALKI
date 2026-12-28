"""Render experimental preview miniatures using NumPy and FFmpeg (not bundled music)."""
from pathlib import Path
import subprocess

import numpy as np

RATE = 32000
OUT = Path(__file__).resolve().parents[1] / "build" / "music-generated-preview"
# Key, bpm, bass and chord voicings, lead in half-beat slots. None marks a rest.
SCORES = [
    ("last_light", 80, [(38, 57, 61, 64, 66), (33, 56, 59, 61, 64),
                        (35, 57, 61, 62, 66), (31, 55, 59, 62, 69)],
     [76, None, 73, 69, 71, None, None, 73, 76, None, 78, None, 73, None, 71, None]),
    ("night_market", 112, [(36, 55, 60, 64, 71), (40, 55, 59, 62, 66),
                           (33, 55, 60, 64, 67), (38, 57, 60, 62, 66)],
     [67, 71, 72, None, 76, 74, None, 71, 67, None, 66, 67, 71, None, 74, None]),
    ("polar_lodge", 64, [(41, 57, 60, 64, 67), (36, 55, 59, 62, 64),
                         (38, 53, 57, 60, 64), (34, 53, 57, 60, 62)],
     [81, None, None, 79, None, 76, None, None, 72, None, 74, None, None, None, 76, None]),
]


def render(index, score):
    OUT.mkdir(parents=True, exist_ok=True)
    name, tempo, chords, lead = score
    beat = 60 / tempo
    length = round((beat * 128 + 4) * RATE)
    mix = np.zeros((length, 2))
    rng = np.random.default_rng(427 + index)

    def voice(at, note, duration, level, pan=0, color="keys"):
        start = round(at * RATE)
        t = np.arange(min(round(duration * RATE), length - start)) / RATE
        phase = 2 * np.pi * (440 * 2 ** ((note - 69) / 12)) * t
        envelope = (1 - np.exp(-t * 160)) * np.exp(-t * 3.1 / duration)
        if color == "pad":
            envelope = np.sin(np.pi * t / duration) ** 2
            wave = (np.sin(phase) + .45 * np.sin(phase * 1.002) + .24 * np.sin(phase * 2.001))
        elif color == "pluck":
            wave = np.sin(phase + np.sin(phase * 2.002) * .87 * np.exp(-t * 4))
            wave += (.24 + .18 * index) * np.sin(phase * 3.01) * np.exp(-t * 5)
        elif color == "kick":
            envelope = (1 - np.exp(-t * 900)) * np.exp(-t * 15)
            wave = np.sin(2 * np.pi * (50 * t + 2.2 * (1 - np.exp(-t * 42))))
        elif color == "brush":
            wave = np.diff(rng.standard_normal(len(t) + 1)) * .42
            envelope = np.exp(-t * 40)
        else:
            wave = np.sin(phase) + .16 * np.sin(phase * 2) + .06 * np.sin(phase * 3)
        envelope *= np.clip((duration - t) * 25, 0, 1)
        mix[start:start + len(t)] += (wave * level * envelope)[:, None] * np.sqrt([1 - pan, 1 + pan])

    for bar in range(32):
        part = bar // 4
        root, *chord = chords[bar % 4]
        start = 4 * bar * beat
        for j, note in enumerate(chord):
            voice(start + j * .023, note, beat * 5, .046, (j - 1.5) * .35, "pad")
            voice(start + j * .032, note, beat * 2.7, .08, (j - 1.5) * .24)
        voice(start, root, beat * 4, .26)
        if 1 <= part <= 6:
            voice(start + beat * 2.5, root + (7 if bar % 2 else 12), beat * 1.5, .145)
        if index != 2 and 1 <= part <= 6 and part != 4:
            for b in ([0, 1.75, 2.5] if not index else [0, 1, 2, 3]):
                voice(start + b * beat, 0, .38, .23, color="kick")
            for b in range(8):
                voice(start + b * beat / 2 + (b % 2) * .023, 0, .14,
                      .068 if b in (2, 6) else .021, (b % 3 - 1) * .45, "brush")
        for j in range(8):
            if part in (2, 3, 5, 6) or index == 1 and part == 1:
                voice(start + j * beat / 2, chord[(j * 3 + bar) % 4], beat * 1.08,
                      .062, .5 * np.sin(j), "pluck")
            note = lead[bar % 2 * 8 + j]
            if note and part in (1, 3, 4, 5, 6) and (part != 4 or j < 4):
                if bar % 4 == 3 and j > 3:
                    note = chord[1] + 12
                voice(start + j * beat / 2, note, beat * 2.25, .14, -.15, "pluck")
    dry = mix.copy()
    for seconds, gain in [(.043, .12), (.077, .10), (.75 * beat, .22), (beat * 1.5, .12)]:
        d = round(seconds * RATE)
        mix[d:] += dry[:-d, ::-1] * gain
    mix[:RATE] *= np.linspace(0, 1, RATE)[:, None]
    mix[-RATE * 4:] *= np.linspace(1, 0, RATE * 4)[:, None]
    pcm = np.tanh(mix * 1.3)
    pcm = (pcm * (26500 / np.abs(pcm).max())).astype("<i2")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE),
                    "-ac", "2", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "112k",
                    "-y", str(OUT / (name + ".mp3"))], input=pcm.tobytes(), check=True)


if __name__ == "__main__":
    for i, item in enumerate(SCORES):
        render(i, item)
