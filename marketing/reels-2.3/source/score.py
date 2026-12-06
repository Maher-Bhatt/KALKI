"""Original 120 BPM score for the KALKI reels (synthesised here, no samples, no licensed music).

python score.py <out.wav> <plan>   plan = reel | story
A beat is 0.5 s (15 video frames at 30 fps), so every cut in the edit lands on the grid.
Needs numpy and scipy.
"""
import sys
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
BEAT = 0.5
rng = np.random.default_rng(7)


def t_of(n):
    return np.arange(int(n * SR)) / SR


def env(n, a=0.002, d=0.3, curve=4.0):
    t = t_of(n)
    e = np.minimum(t / a, 1.0) * np.exp(-curve * t / max(d, 1e-3))
    return e


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'lowpass', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'highpass', fs=SR, output='sos'), x)


def kick(punch=1.0):
    n = 0.45
    t = t_of(n)
    f = 45 + 150 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * 7)
    click = hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 300) * 0.35
    return np.tanh((body + click) * 1.8 * punch) * 0.9


def clap():
    n = 0.35
    t = t_of(n)
    noise = bp(rng.standard_normal(len(t)), 900, 4500)
    e = np.zeros_like(t)
    for off in (0, 0.011, 0.022):
        i = int(off * SR)
        e[i:] += np.exp(-(t[: len(t) - i]) * 38)
    tail = np.exp(-t * 9) * 0.35
    return noise * (e + tail) * 0.5


def hat(open_=False):
    n = 0.3 if open_ else 0.06
    t = t_of(n)
    x = hp(rng.standard_normal(len(t)), 7000, 3)
    return x * np.exp(-t * (14 if open_ else 90)) * (0.22 if open_ else 0.18)


def boom():
    """Cinematic hit: sub drop + noise crack + long tail."""
    n = 2.2
    t = t_of(n)
    f = 30 + 90 * np.exp(-t * 6)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6)
    crack = bp(rng.standard_normal(len(t)), 200, 6000) * np.exp(-t * 18) * 0.6
    tail = lp(rng.standard_normal(len(t)), 900) * np.exp(-t * 2.2) * 0.25
    return np.tanh((sub * 1.4 + crack + tail) * 1.3) * 0.95


def riser(n):
    t = t_of(n)
    x = rng.standard_normal(len(t))
    out = np.zeros_like(t)
    seg = 2048
    for i in range(0, len(t), seg):
        k = i / len(t)
        lo = 300 + 6000 * k ** 2
        out[i:i + seg] = bp(x[i:i + seg + 0], lo, min(lo * 2.2, 20000))[: len(out[i:i + seg])]
    pitch = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (3 * (t / n) ** 2)) / SR) * 0.15
    return (out * 0.5 + pitch) * (t / n) ** 2


def whoosh(n=0.5):
    t = t_of(n)
    x = rng.standard_normal(len(t))
    out = np.zeros_like(t)
    seg = 1024
    for i in range(0, len(t), seg):
        k = i / len(t)
        c = 800 + 5000 * np.sin(np.pi * k)
        out[i:i + seg] = bp(x[i:i + seg], c * 0.6, c * 1.4)[: len(out[i:i + seg])]
    return out * np.sin(np.pi * t / n) ** 2 * 0.45


def saw(freq, n, detune=(-0.12, 0, 0.12)):
    t = t_of(n)
    out = np.zeros_like(t)
    for d in detune:
        f = freq * 2 ** (d / 12)
        out += 2 * ((t * f) % 1) - 1
    return out / len(detune)


def note(m):
    return 440 * 2 ** ((m - 69) / 12)


# A minor: Am - F - C - G (one chord per bar of 4 beats)
CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
ROOTS = [33, 29, 36, 31]


def bass(root, n):
    t = t_of(n)
    f = note(root)
    x = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    return np.tanh(x * 2.2) * env(n, 0.004, n * 0.9, 2.5) * 0.55


def pad(chord, n):
    x = sum(saw(note(m), n) for m in chord) / len(chord)
    x = lp(x, 1800)
    t = t_of(n)
    return x * np.minimum(t / 0.05, 1) * np.exp(-t * 0.6) * 0.32


def pluck(m, n=0.22):
    x = lp(saw(note(m), n, (0, 0.08)), 4200)
    return x * env(n, 0.002, 0.12, 5) * 0.28


class Mix:
    def __init__(self, seconds):
        self.buf = np.zeros(int(seconds * SR) + SR * 3)
        self.duck = np.ones_like(self.buf)

    def add(self, x, at, gain=1.0):
        i = int(at * SR)
        j = min(len(self.buf), i + len(x))
        self.buf[i:j] += x[: j - i] * gain

    def sidechain(self, at, depth=0.55, rel=0.22):
        i = int(at * SR)
        t = t_of(rel)
        curve = 1 - depth * (1 - t / rel) ** 2
        j = min(len(self.duck), i + len(curve))
        self.duck[i:j] = np.minimum(self.duck[i:j], curve[: j - i])


def groove(m, music, beats, b0, b1, intensity=1.0, rolls=False, stabs=False, hats_open=False):
    """Full beat between beats b0 and b1 (exclusive). `music` gets the ducked tonal layers."""
    for b in range(b0, b1):
        at = b * BEAT
        bar = (b // 4) % 4
        m.add(kick(), at, 0.95 * intensity)
        m.sidechain(at)
        if b % 2 == 1:
            m.add(clap(), at, 0.85)
        for s in range(2):
            m.add(hat(), at + s * BEAT / 2 + (0.012 if s else 0), 0.9 if s else 0.6)
        if hats_open and b % 2 == 0:
            m.add(hat(True), at + BEAT / 2, 0.8)
        if rolls and b % 4 == 3:
            for s in range(4):
                m.add(hat(), at + BEAT / 2 + s * BEAT / 8, 0.5 + s * 0.12)
        # 808 bass on the off-beat pulse
        music.add(bass(ROOTS[bar], BEAT * 0.9), at, 1.0)
        music.add(bass(ROOTS[bar] + 12, BEAT * 0.4), at + BEAT * 0.75, 0.5)
        if b % 4 == 0:
            music.add(pad(CHORDS[bar], BEAT * 4), at, 1.0)
        arp = CHORDS[bar] + [CHORDS[bar][0] + 12]
        for s in range(2):
            music.add(pluck(arp[(b * 2 + s) % 4] + 12), at + s * BEAT / 2, 0.9 if stabs else 0.6)


def tick():
    n = 0.05
    t = t_of(n)
    return bp(rng.standard_normal(len(t)), 2500, 9000) * np.exp(-t * 120) * 0.5 + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 90) * 0.3


def halftime(m, music, b0, b1, soft=0.7):
    """A calmer groove: kick on 1, clap on 3, light hats, pads and plucks."""
    for b in range(b0, b1):
        at = b * BEAT
        bar = (b // 4) % 4
        if b % 4 == 0 or (b % 8 == 6):
            m.add(kick(0.8), at, 0.8 * soft)
            m.sidechain(at, 0.35)
        if b % 4 == 2:
            m.add(clap(), at, 0.7 * soft)
        m.add(hat(), at + BEAT / 2, 0.45 * soft)
        if b % 4 == 0:
            music.add(pad(CHORDS[bar], BEAT * 4), at, 1.1)
            music.add(bass(ROOTS[bar], BEAT * 1.8), at, 0.8)
        music.add(pluck((CHORDS[bar] + [CHORDS[bar][0] + 12])[b % 4] + 12, 0.4), at, 0.45 * soft)


def render_new(plan):
    if plan == 'pov':
        beats = 56
        m, music = Mix(beats * BEAT), Mix(beats * BEAT)
        m.add(boom(), 0, 0.9)
        m.add(riser(BEAT * 3.6), 0.2, 0.55)
        m.add(boom(), 2 * BEAT, 0.6)
        m.add(boom(), 4 * BEAT, 1.0)
        groove(m, music, beats, 4, 36, rolls=True, stabs=True)
        for b in (12, 20, 28):
            m.add(whoosh(0.6), b * BEAT - 0.3, 0.8)
        for k in range(16):
            m.add(whoosh(0.22), 20 * BEAT + k * 10 / 30 - 0.08, 0.35)
        # Tension before #5: drums drop out, a riser, one beat of silence.
        music.add(pad([57, 60, 63], BEAT * 4) * 1.2, 36 * BEAT)
        m.add(riser(BEAT * 3.5), 36 * BEAT, 0.8)
        m.add(boom(), 40 * BEAT, 1.0)
        groove(m, music, beats, 40, 52, hats_open=True, stabs=True, rolls=True)
        fin = 52
    elif plan == 'vibe':
        beats = 48
        m, music = Mix(beats * BEAT), Mix(beats * BEAT)
        m.add(boom(), 0, 0.9)
        groove(m, music, beats, 0, 8, stabs=True)
        m.add(riser(BEAT * 2), 6 * BEAT, 0.5)
        m.add(boom(), 8 * BEAT, 0.8)
        groove(m, music, beats, 8, 16, hats_open=True)
        for k in range(24):
            m.add(tick(), 8 * BEAT + k * 5 / 30, 0.9)
        m.add(boom(), 16 * BEAT, 0.7)
        groove(m, music, beats, 16, 28, stabs=True, rolls=True)
        for b in range(16, 28):
            m.add(tick(), b * BEAT, 0.8)
            m.add(whoosh(0.3), b * BEAT - 0.12, 0.4)
        halftime(m, music, 28, 32)
        m.add(boom(), 32 * BEAT, 0.7)
        groove(m, music, beats, 32, 40, stabs=True)
        for b in range(32, 38):
            m.add(tick(), b * BEAT, 0.7)
        m.add(riser(BEAT * 2), 38 * BEAT, 0.5)
        fin = 40
    else:  # help: a day with KALKI, 110 beats (55 s)
        beats = 110
        m, music = Mix(beats * BEAT), Mix(beats * BEAT)
        for b in (0, 2, 4):
            m.add(boom(), b * BEAT, 0.55)
        music.add(pad([57, 60, 64], BEAT * 8) * 0.9, 0)
        m.add(riser(BEAT * 3.6), 4.2 * BEAT, 0.5)
        m.add(boom(), 8 * BEAT, 0.8)
        halftime(m, music, 8, 96)
        for b in range(16, 96, 12):
            m.add(whoosh(0.7), b * BEAT - 0.35, 0.55)
        m.add(riser(BEAT * 4), 92 * BEAT, 0.5)
        fin = 96
        m.add(boom(), fin * BEAT, 0.8)
        music.add(pad([57, 60, 64, 69], BEAT * 14) * 1.3, fin * BEAT)
        for b in range(fin, beats, 2):
            music.add(pluck(69 + (b - fin) % 5, 0.6), b * BEAT, 0.4)
        return finish_mix(m, music, beats)
    m.add(riser(BEAT * 4), (fin - 4) * BEAT, 0.6)
    m.add(boom(), fin * BEAT, 1.0)
    music.add(pad([57, 60, 64, 69], BEAT * 8) * 1.4, fin * BEAT)
    for b in range(fin, beats, 2):
        music.add(pluck(69 + (b - fin) % 4, 0.5), b * BEAT, 0.5)
    return finish_mix(m, music, beats)


def finish_mix(m, music, beats):
    out = m.buf + music.buf * music.duck
    out = out[: int(beats * BEAT * SR)]
    fade = int(0.04 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)
    out = np.tanh(out * 1.15)
    return out / (np.max(np.abs(out)) / 0.89)


def render(plan):
    if plan in ('pov', 'vibe', 'help'):
        return render_new(plan)
    if plan == 'story':
        beats = 30
        sections = dict(hook=(0, 4), drop=4, end_build=24, final=24, outro_end=30)
    else:
        beats = 64
        sections = dict(hook=(0, 4), drop=4, end_build=56, final=56, outro_end=64)
    m = Mix(beats * BEAT)
    music = Mix(beats * BEAT)

    # Hook: a hit on every word, a riser into the drop, half a beat of silence before it.
    h0, h1 = sections['hook']
    for b in range(h0, h1 - 1):
        m.add(boom(), b * BEAT, 0.75)
    m.add(riser(BEAT * 3.4), 0.0, 0.7)
    t = t_of(BEAT * 3.5)
    music.add(lp(saw(note(45), BEAT * 3.5, (-0.2, 0.2)), 600) * np.minimum(t / 0.3, 1) * 0.25, 0.0)

    d = sections['drop']
    fin = sections['final']
    m.add(boom(), d * BEAT, 1.0)
    if plan == 'story':
        groove(m, music, beats, d, 8, rolls=True)
        m.add(boom(), 8 * BEAT, 0.6)
        groove(m, music, beats, 8, 14, hats_open=True, stabs=True)
        for k in range(12):
            m.add(whoosh(0.25), 8 * BEAT + k * BEAT / 2 - 0.1, 0.5)
        groove(m, music, beats, 14, 20, stabs=True)
        m.add(whoosh(0.6), 20 * BEAT - 0.3, 0.8)
        groove(m, music, beats, 20, fin, rolls=True, stabs=True)
    else:
        groove(m, music, beats, d, 16, rolls=True)
        m.add(whoosh(0.6), 16 * BEAT - 0.3, 0.8)
        groove(m, music, beats, 16, 24, rolls=True)
        m.add(boom(), 24 * BEAT, 0.7)
        groove(m, music, beats, 24, 36, hats_open=True, stabs=True)
        for b in range(24, 36):
            m.add(whoosh(0.4), b * BEAT - 0.2, 0.5)
        m.add(boom(), 36 * BEAT, 0.6)
        groove(m, music, beats, 36, 48, stabs=True, rolls=True)
        groove(m, music, beats, 48, fin, hats_open=True, stabs=True, rolls=True)
        for b in range(48, fin):
            m.add(whoosh(0.35), b * BEAT - 0.17, 0.45)
    m.add(riser(BEAT * 4), (fin - 4) * BEAT, 0.6)
    # Final hit and a ringing chord to close.
    m.add(boom(), fin * BEAT, 1.0)
    music.add(pad([57, 60, 64, 69], BEAT * 8) * 1.4, fin * BEAT)
    for b in range(fin, sections['outro_end'], 2):
        music.add(pluck(69 + (b - fin) % 4, 0.5), b * BEAT, 0.5)
    m.add(boom(), (sections['outro_end'] - 2) * BEAT, 0.55)

    out = m.buf + music.buf * music.duck
    out = out[: int(beats * BEAT * SR)]
    fade = int(0.04 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)
    out = np.tanh(out * 1.15)
    out /= np.max(np.abs(out)) / 0.89
    return out


def write(path, x):
    st = np.stack([x, np.roll(x, 24) * 0.98], axis=1)  # slight width
    data = (st * 32767).astype('<i2').tobytes()
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data)


if __name__ == '__main__':
    write(sys.argv[1], render(sys.argv[2] if len(sys.argv) > 2 else 'reel'))
