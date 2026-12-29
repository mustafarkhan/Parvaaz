"""Instruments, sound effects and the final mix shared by the scores of the films. FILM picks the timeline."""
import json
import os
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
FILM = os.environ.get('FILM', 'demo')
rng = np.random.default_rng(3)
tl = json.loads((Path(__file__).parent / ('timeline.json' if FILM == 'demo' else f'{FILM}.json')).read_text())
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


def horn(m, d):
    t = T(d)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t - 0.3, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(m) * vib) / SR
    x = sum(np.sin(k * ph) * np.exp(-k * 0.34) for k in range(1, 13)) + 0.5 * sum(np.sin(k * ph * 1.0035) * np.exp(-k * 0.4) for k in range(1, 9))
    return x * adsr(d, 0.06, 0.18)


# --- synthesisers ------------------------------------------------------------
def reese(m, d, bright, bite=2.4):
    """A growling bass: detuned saws, driven hard, with the filter snapping shut."""
    x = saw(hz(m), d, (-17, 0, 16), 1.0) + 0.7 * saw(hz(m + 12), d, (-9, 11), 1.0)
    t = T(d)
    m1 = np.exp(-t * 9)
    x = filt(x, 40, 380) * (1 - m1) + filt(x, 40, bright) * m1
    return np.tanh(x * bite) * adsr(d, 0.004, 0.03) * 0.8 + np.sin(2 * np.pi * hz(m) * t) * adsr(d, 0.004, 0.03) * 0.9


def clap():
    t = T(0.5)
    n = rng.standard_normal(len(t))
    e = sum(np.exp(-np.abs(t - o) * 190) * (t >= o) for o in (0, 0.012, 0.024)) + np.exp(-t * 11) * 0.7
    return filt(n, 700, 7500) * e + np.sin(2 * np.pi * 170 * t) * np.exp(-t * 22) * 0.9


def bell(m, d=0.9):
    t = T(d)
    f = hz(m)
    return (np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 7) * np.sin(2 * np.pi * f * 3.51 * t)) * np.exp(-t * 5)) * np.clip(t / 0.002, 0, 1)


def lead(m, d):
    t = T(d)
    vib = 1 + 0.005 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.2) * 3, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(m) * vib) / SR
    x = sum(np.sin(k * ph) / k + np.sin(k * ph * 1.006) / k for k in range(1, 14))
    return filt(np.tanh(x * 0.9), 150, 4200) * adsr(d, 0.02, 0.12)


def reverse(d):
    return CRASH[:int(d * SR)][::-1] * np.linspace(0, 1, int(d * SR)) ** 2


def cached(store, key, make):
    if key not in store:
        store[key] = make()
    return store[key]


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


def rotor(d, peak):
    """Helicopters coming close: blade slaps over a turbine."""
    t = T(d)
    env = 1 / (1 + ((t - peak) / 1.1) ** 2) + 0.12
    slap = sum(np.maximum(0, np.sin(2 * np.pi * f * t + o)) ** 9 for f, o in ((18, 0), (21, 1.3), (17, 2.1)))
    n = rng.standard_normal(len(t))
    return (filt(n, 40, 500) * slap * 2.2 + filt(n, 900, 3800) * 0.25) * env * adsr(d, 0.3, 0.2)


def finish(path):
    SOUNDS = {'jet': jet, 'launch': launch, 'blast': blast, 'gun': gun, 'rotor': rotor}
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
    with wave.open(path, 'wb') as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(pcm.tobytes())
    rms = lambda a, b: round(float(20 * np.log10(np.sqrt(np.mean(out[:, int(a * SR):int(b * SR)] ** 2)) + 1e-9)), 1)
    print(f'{TOTAL:.1f} s', 'loudness by 6 s:', [rms(x, min(x + 6, TOTAL)) for x in np.arange(0, TOTAL, 6)], 'peak', round(float(np.abs(out).max()), 2))
