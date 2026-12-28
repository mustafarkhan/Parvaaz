"""Original score and sound effects for the demo video, synthesised from scratch and timed to timeline.json.

Usage: python3 music.py out.wav
"""
import json
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
BEAT = 0.5  # 120 BPM
rng = np.random.default_rng(3)
tl = json.loads((Path(__file__).parent / 'timeline.json').read_text())
shots = {}
at = 0.0
for s in tl['shots']:
    shots[s['name']] = at
    at += s['dur']
TOTAL = at
N = int((TOTAL + 1.0) * SR)

drums = np.zeros((2, N))
music = np.zeros((2, N))
wet = np.zeros((2, N))
fx = np.zeros((2, N))


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def filt(x, lo=None, hi=None, order=2):
    """Zero-phase filter in the frequency domain."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    if hi:
        X = X / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        X = X * np.sqrt((f / lo) ** (2 * order) / (1 + (f / lo) ** (2 * order)))
    return np.fft.irfft(X, len(x))


def put(bus, x, t, gain=1.0, pan=0.0, send=0.0):
    i = int(t * SR)
    if i >= N:
        return
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), N - i)
    l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    bus[0, i:i + n] += x[:n] * gain * l
    bus[1, i:i + n] += x[:n] * gain * r
    if send:
        wet[0, i:i + n] += x[:n] * gain * send * l
        wet[1, i:i + n] += x[:n] * gain * send * r


def T(d):
    return np.arange(int(d * SR)) / SR


def adsr(d, a, r):
    t = T(d)
    return np.clip(t / a, 0, 1) * np.clip((d - t) / r, 0, 1)


def saw(f, d, detune=(0,), bright=1.0):
    t = T(d)
    out = np.zeros(len(t))
    for c in detune:
        ff = f * 2 ** (c / 1200)
        ph = rng.random()
        for k in range(1, int(min(40, 14000 / ff)) + 1):
            out += np.sin(2 * np.pi * k * (ff * t + ph)) / k ** (1.6 - 0.6 * bright)
    return out / len(detune)


# --- drums -------------------------------------------------------------------
def kick():
    t = T(0.42)
    f = 46 + 130 * np.exp(-t * 38)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5) * 2.2) + rng.standard_normal(len(t)) * np.exp(-t * 260) * 0.25


def boom(d=2.6):
    t = T(d)
    f = 34 + 52 * np.exp(-t * 9)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.0)
    return np.tanh(x * 2.4) + filt(rng.standard_normal(len(t)), 60, 420) * np.exp(-t * 4.5) * 0.9


def taiko(p=1.0):
    t = T(0.7)
    f = p * (72 + 70 * np.exp(-t * 26))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8) + filt(rng.standard_normal(len(t)), 120, 1400) * np.exp(-t * 30) * 0.9


def snare():
    t = T(0.5)
    return np.sin(2 * np.pi * 185 * t) * np.exp(-t * 24) * 0.6 + filt(rng.standard_normal(len(t)), 900, 9000) * np.exp(-t * 13) * 0.9


def hat(d=0.06):
    t = T(d + 0.03)
    return filt(rng.standard_normal(len(t)), 7000) * np.exp(-t / d * 3.2)


def crash():
    t = T(3)
    return filt(rng.standard_normal(len(t)), 3500) * np.exp(-t * 1.6)


KICK, BOOM, TAIKO, TAIKO2, SNARE, HAT, OPEN, CRASH = kick(), boom(), taiko(), taiko(1.35), snare(), hat(), hat(0.16), crash()


def braam(root, d=2.4):
    x = saw(hz(root), d, (-9, 0, 8), 0.9) + 0.8 * saw(hz(root + 12), d, (-6, 7), 0.8) + 0.5 * saw(hz(root + 19), d, (-5, 5), 0.6)
    t = T(d)
    dark, light = filt(x, 30, 260), filt(x, 30, 2300)
    m = np.exp(-t * 2.3) * np.clip(t / 0.05, 0, 1)
    return np.tanh((dark * (1 - m) + light * m) * 1.3) * adsr(d, 0.02, 1.1)


def riser(d):
    t = T(d)
    n = rng.standard_normal(len(t))
    k = t / d
    out = np.zeros(len(t))
    for c, w in ((500, 0.0), (1400, 0.33), (3600, 0.66), (8000, 1.0)):
        out += filt(n, c * 0.6, c * 1.5) * np.exp(-((k - w) * 3.2) ** 2) * 2
    tone = np.sin(2 * np.pi * np.cumsum(hz(50) * 2 ** (k * 2)) / SR)
    return (out + tone * 0.35) * k ** 2.2


# --- harmony: D minor, one chord a bar --------------------------------------
Dm, Bb, F, C, Gm, A = (38, 62, 65, 69), (34, 58, 62, 65), (41, 60, 65, 69), (36, 60, 64, 67), (43, 58, 62, 67), (33, 57, 61, 64)
bars = int(np.ceil(TOTAL / 2))
prog = [Dm, Bb, F, C, Dm, Bb, Gm, A]
chord = lambda b: prog[b % 8]

drop = shots['title']
parade = shots['jet1']
calm = shots['hit']
levels = shots['levels']
final = shots['finale']

pads = {}


def pad(ch, bright):
    if (ch, bright) not in pads:
        x = sum(saw(hz(m), 2.7, (-11, -3, 5, 12), 0.5) for m in ch[1:]) + saw(hz(ch[0] + 12), 2.7, (-6, 6), 0.4)
        pads[ch, bright] = filt(x, 90, bright) * adsr(2.7, 0.5, 0.7)
    return pads[ch, bright]


plucks = {}


def pluck(m, bright=2600):
    if (m, bright) not in plucks:
        t = T(0.24)
        plucks[m, bright] = filt(saw(hz(m), 0.24, (-7, 7), 0.9), 80, bright) * np.exp(-t * 15) * np.clip(t / 0.002, 0, 1)
    return plucks[m, bright]


def bass(m, d):
    return np.tanh(filt(saw(hz(m), d, (-5, 5), 0.8), 28, 620) * 1.8 + np.sin(2 * np.pi * hz(m) * T(d))) * adsr(d, 0.006, 0.05)


basses = {}


def horn(m, d):
    t = T(d)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t - 0.3, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(m) * vib) / SR
    x = sum(np.sin(k * ph) * np.exp(-k * 0.34) for k in range(1, 13)) + 0.5 * sum(np.sin(k * ph * 1.0035) * np.exp(-k * 0.4) for k in range(1, 9))
    return x * adsr(d, 0.06, 0.18)


for b in range(bars):
    t0 = b * 2.0
    ch = chord(b)
    intro, breakdown, end = t0 < drop, calm <= t0 < final, t0 >= final
    full = not intro and not breakdown
    big = parade <= t0 < calm or end
    swell = 0.35 + 0.65 * min(1, t0 / drop) if intro else 1
    put(music, pad(ch, 900 if intro or breakdown else 2600), t0, 0.075 * swell, 0, 0.5)
    arp = [ch[1], ch[2], ch[3], ch[2], ch[1] + 12, ch[3], ch[2], ch[3]] * 2
    if t0 >= 4:
        for i, m in enumerate(arp):
            level = (0.05 + 0.09 * max(0, (t0 - 4) / (drop - 4))) if intro else 0.10 if breakdown else 0.15
            put(music, pluck(m + (12 if big and i % 4 == 0 else 0), 1300 if intro or breakdown else 3200), t0 + i * 0.125, level * (1.25 if i % 4 == 0 else 0.8), 0.45 if i % 2 else -0.45, 0.25)
    if full:
        for i in range(8):
            key = (ch[0], i % 2)
            if key not in basses:
                basses[key] = bass(ch[0] + (12 if i % 2 else 0), 0.235)
            put(music, basses[key], t0 + i * 0.25, 0.30)
        for i in range(4):
            put(drums, KICK, t0 + i * BEAT, 0.85)
        put(drums, SNARE, t0 + 0.5, 0.42, 0, 0.25)
        put(drums, SNARE, t0 + 1.5, 0.42, 0, 0.25)
        for i in range(16):
            put(drums, OPEN if i % 4 == 2 else HAT, t0 + i * 0.125, 0.10 if i % 4 == 2 else 0.055, 0.25 if i % 2 else -0.2)
        for i, g in ((0, 1), (3, 0.5), (6, 0.75), (10, 0.6), (12, 0.8), (14, 0.5), (15, 0.6)):
            put(drums, TAIKO if i % 4 == 0 else TAIKO2, t0 + i * 0.125, 0.34 * g, -0.3 if i % 3 else 0.3, 0.3)
    elif intro:
        put(drums, BOOM, t0, 0.32 + 0.25 * t0 / drop, 0, 0.3)
        if t0 >= 6:
            for i in (0, 3, 6, 8, 11, 14):
                put(drums, TAIKO, t0 + i * 0.125, 0.22 * (t0 - 4) / (drop - 4), 0.2, 0.4)
    else:
        put(drums, BOOM, t0, 0.5, 0, 0.3)
        for i in (0, 4, 6, 8, 12, 14):
            put(drums, TAIKO, t0 + i * 0.125, 0.3, -0.2, 0.35)

# Heartbeat of the theme: low horns in the action, an octave up for the parade and the ending.
theme = [(0, 62, 1.5), (1.5, 65, 0.5), (2, 69, 1.5), (3.5, 67, 0.5), (4, 65, 1.0), (5, 64, 1.0), (6, 62, 1.0), (7, 60, 1.0),
         (8, 62, 1.5), (9.5, 65, 0.5), (10, 70, 1.5), (11.5, 69, 0.5), (12, 67, 1.0), (13, 65, 1.0), (14, 64, 2.0)]
starts = [(drop, 0, 0.13, calm), (drop + 16, 0, 0.14, parade), (parade, 12, 0.13, calm), (parade, 0, 0.12, calm), (final, 12, 0.13, TOTAL - 1.5), (final, 0, 0.14, TOTAL - 1.5)]
for start, up, g, stop in starts:
    start = np.floor(start / 2) * 2
    for t, m, d in theme:
        if start + t < stop and start + t >= drop:
            put(music, horn(m + up, d * 0.97), start + t, g, 0.12 if up else -0.12, 0.6)

for t, root in ((drop, 26), (shots['s400'], 34), (shots['strike'], 26), (shots['navy'], 31), (parade, 26), (calm, 29), (final, 26)):
    put(music, braam(root), t, 0.42, 0, 0.5)
    put(drums, BOOM, t, 0.8, 0, 0.4)
    put(drums, CRASH, t, 0.2, 0.2, 0.3)
for d, t in ((3.0, drop), (2.0, parade), (2.0, final), (1.0, shots['s400']), (1.0, shots['strike'])):
    put(music, riser(d), t - d, 0.2, 0, 0.3)
for k in range(3):
    put(drums, BOOM, levels + 0.3 + k, 0.95, 0, 0.5)
    put(music, braam(26 + k * 3, 1.3), levels + 0.3 + k, 0.36, 0, 0.5)

# A held breath before the drop and the ending.
for t in (drop, final):
    i, j = int((t - 0.32) * SR), int(t * SR)
    fade = np.linspace(1, 0.05, j - i)
    for bus in (music, drums):
        bus[:, i:j] *= fade


# --- engines, launches and explosions -----------------------------------------
def jet(d, peak, close=1.0):
    """A pass: noise that swells, brightens and drops in pitch."""
    t = T(d)
    n = rng.standard_normal(len(t))
    env = 1 / (1 + ((t - peak) / (0.42 * close)) ** 2)
    low, high = filt(n, 50, 420), filt(n, 500, 4200)
    crackle = 1 + 0.5 * filt(rng.standard_normal(len(t)), 20, 70) * 6
    whine = np.sin(2 * np.pi * np.cumsum(np.where(t < peak, 1900, 1900) * (1 - 0.18 * (1 + np.tanh((t - peak) * 5)))) / SR)
    return (low * 2.4 * crackle + high * env * 0.9) * env + whine * env ** 2 * 0.04


def launch():
    t = T(1.9)
    n = rng.standard_normal(len(t))
    return (filt(n, 300, 5200) * np.exp(-t * 2.2) + filt(n, 60, 380) * 2.2 * np.exp(-t * 1.7)) * np.clip(t / 0.02, 0, 1)


def blast(size=1.0):
    t = T(3.2)
    n = rng.standard_normal(len(t))
    body = filt(n, 28, 230) * 4.2 * np.exp(-t * 1.6 / size) + filt(n, 200, 2600) * np.exp(-t * 5)
    sub = np.sin(2 * np.pi * np.cumsum(30 + 50 * np.exp(-t * 7)) / SR) * np.exp(-t * 2.2) * 1.4
    return np.tanh((body + sub) * 1.4)


def gun(d):
    t = T(d)
    beat = np.maximum(0, np.sin(2 * np.pi * 42 * t)) ** 3
    return filt(rng.standard_normal(len(t)), 90, 3600) * beat * 2 * adsr(d, 0.01, 0.08)


SOUNDS = {'jet': jet, 'launch': launch, 'blast': blast, 'gun': gun}
for s in tl['shots']:
    for name, t, gain, pan, *args in s.get('sounds', []):
        x = SOUNDS[name](*args)
        lead = args[1] if name == 'jet' else 0
        put(fx, x, shots[s['name']] + t - lead, gain, pan, 0.25)

# --- room, balance and finish ---------------------------------------------------
t = T(2.8)
out = np.zeros((2, N))
for c in range(2):
    ir = filt(rng.standard_normal(len(t)), 180, 5200) * np.exp(-t * 2.4)
    ir /= np.sqrt(np.sum(ir ** 2))
    size = N + len(ir)
    hall = np.fft.irfft(np.fft.rfft(wet[c], size) * np.fft.rfft(ir, size), size)[:N]
    # The music ducks a little under the drums and the big sounds.
    hit = np.abs(drums[c]) + 0.8 * np.abs(fx[c])
    w = int(0.05 * SR)
    env = np.convolve(hit, np.ones(w) / w, 'same')
    out[c] = (music[c] + hall * 0.55) / (1 + 1.6 * env) + drums[c] * 0.9 + fx[c] * 0.62
    out[c] = filt(out[c], 26)
out /= np.percentile(np.abs(out), 99.7)
out = np.tanh(out * 0.95) * 0.93
end = int(TOTAL * SR)
out = out[:, :end]
tail = int(1.6 * SR)
out[:, -tail:] *= np.linspace(1, 0, tail) ** 1.5
out[:, :2400] *= np.linspace(0, 1, 2400)
pcm = (np.clip(out, -1, 1).T * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
rms = lambda a, b: round(float(20 * np.log10(np.sqrt(np.mean(out[:, int(a * SR):int(b * SR)] ** 2)) + 1e-9)), 1)
print(f'{TOTAL:.1f} s', 'loudness by 6 s:', [rms(x, min(x + 6, TOTAL)) for x in np.arange(0, TOTAL, 6)], 'peak', round(float(np.abs(out).max()), 2))
