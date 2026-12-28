"""Original score for the trailer: dark, heavy synths at 100 beats a minute, timed to trailer.json.

Usage: FILM=trailer python3 trailer_music.py out.wav
"""
from synth import *

BEAT = 0.6
BAR = 4 * BEAT
S16 = BEAT / 4
bars = int(round(TOTAL / BAR))
drop, fight, breakdown, parade, final = (shots[k] for k in ('t_title', 't_fox', 't_b2', 'p1', 't_end'))
# F minor: F, D flat, A flat, E flat, then a darker turn.
ROOTS = [29, 29, 25, 27, 29, 29, 32, 24]
CHORDS = {29: (53, 56, 60), 25: (53, 56, 61), 27: (51, 55, 58), 32: (51, 56, 60), 24: (52, 55, 60)}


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


CLAP = clap()
stab, hit, tones, pads = {}, {}, {}, {}


def cached(store, key, make):
    if key not in store:
        store[key] = make()
    return store[key]


# Sixteenths: 1 plays the bass, 2 jumps an octave, 0 rests.
GROOVE = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 2, 0, 1, 2, 0]
GROOVE_B = [1, 0, 1, 1, 0, 1, 2, 0, 1, 1, 0, 2, 1, 0, 2, 1]
HOOK = [72, 0, 0, 75, 0, 0, 72, 0, 68, 0, 0, 67, 0, 0, 65, 0]
HOOK_B = [72, 0, 0, 75, 0, 0, 77, 0, 80, 0, 0, 79, 0, 0, 75, 0]

for b in range(bars):
    t0 = b * BAR
    root = ROOTS[b % 8]
    ch = CHORDS[root]
    intro, quiet, end = t0 < drop - 0.01, breakdown - 0.01 <= t0 < parade - 0.01, t0 >= final - 0.01
    fast = fight - 0.01 <= t0 < breakdown - 0.01 or parade - 0.01 <= t0 < final - 0.01
    heavy = not intro and not quiet
    pad = cached(pads, (root, intro or quiet), lambda: filt(sum(saw(hz(m), BAR + 0.6, (-13, -4, 5, 14), 0.6) for m in ch), 110, 850 if intro or quiet else 2100) * adsr(BAR + 0.6, 0.35, 0.6))
    put(music, pad, t0, 0.10 if intro or quiet else 0.085, 0, 0.5)
    hook = HOOK if b % 4 < 3 else HOOK_B
    grow = min(1, (t0 + BAR) / drop)
    for i, m in enumerate(hook):
        if m and t0 >= BAR - 0.01:
            put(music, cached(tones, m, lambda: bell(m)), t0 + i * S16, 0.16 * grow if intro else 0.17 if quiet else 0.12, -0.35 if i % 2 else 0.35, 0.7)
    if intro:
        put(drums, BOOM, t0, 0.35 + 0.35 * grow, 0, 0.4)
        put(drums, TAIKO, t0 + 2.5 * BEAT, 0.22 * grow, 0.2, 0.5)
        if t0 >= 3 * BAR - 0.01:
            put(music, cached(stab, root, lambda: reese(root, BAR, 700, 1.4)), t0, 0.20 * grow)
        if t0 >= 5 * BAR - 0.01:
            n = 8 if t0 < 6 * BAR - 0.01 else 16
            for i in range(n):
                put(drums, SNARE, t0 + i * BAR / n, 0.05 + 0.22 * i / n * grow, 0, 0.3)
    elif quiet:
        put(drums, BOOM, t0, 0.7, 0, 0.5)
        for i in (0, 3, 8, 11):
            put(drums, TAIKO, t0 + i * S16, 0.24, -0.2, 0.5)
        if t0 >= parade - BAR - 0.01:
            for i in range(16):
                put(drums, SNARE, t0 + i * S16, 0.05 + 0.02 * i, 0, 0.3)
    if heavy:
        for i, g in enumerate(GROOVE_B if fast else GROOVE):
            if g:
                m = root + (12 if g == 2 else 0)
                put(music, cached(hit, (m, fast), lambda: reese(m, S16 * 1.7, 3000 if fast else 2100)), t0 + i * S16, 0.36)
        kicks = (0, 4, 8, 12) if fast else (0, 6, 10)
        for i in kicks:
            put(drums, KICK, t0 + i * S16, 1.0)
        for i in ((4, 12) if fast else (8,)):
            put(drums, CLAP, t0 + i * S16, 0.55, 0, 0.35)
        for i in range(16):
            accent = i % 4 == 2
            put(drums, OPEN if accent else HAT, t0 + i * S16, 0.11 if accent else 0.06, 0.3 if i % 2 else -0.25)
        if b % 4 == 3:
            for i in range(10, 16):
                put(drums, TAIKO if i % 2 else TAIKO2, t0 + i * S16, 0.22 + 0.04 * (i - 10), 0.3 - 0.1 * (i - 10), 0.3)
        put(drums, TAIKO, t0, 0.45, 0, 0.3)

# The tune soars in the fight, the parade and the ending.
TUNE = [(0, 72, 3), (3, 75, 1), (4, 73, 2.5), (6.5, 72, 1.5), (8, 72, 3), (11, 80, 1), (12, 79, 2), (14, 75, 2)]
for start, stop, g in ((fight, breakdown, 0.13), (parade, final, 0.15), (final, TOTAL - 2, 0.15)):
    at = start
    while at < stop - 0.01:
        for beat, m, d in TUNE:
            when = at + beat * BEAT
            if when < stop - 0.01:
                put(music, lead(m, min(d * BEAT, stop - when) * 0.98), when, g, 0, 0.6)
                put(music, horn(m - 24, d * BEAT * 0.98), when, g * 0.8, 0, 0.4)
        at += 16 * BEAT

for t, root in ((0, 29), (shots['t_nozzle'], 25), (drop, 17), (shots['t_canyon'] , 29), (fight, 29), (shots['t_sam'], 25), (breakdown, 29), (parade, 29), (final, 17)):
    big = t in (drop, final, parade, fight)
    put(music, braam(root + 12 if root < 20 else root, 2.6), t, 0.5 if big else 0.32, 0, 0.6)
    put(drums, BOOM, t, 1.0 if big else 0.6, 0, 0.4)
    if big:
        put(drums, CRASH, t, 0.28, 0.2, 0.3)
        put(drums, reverse(1.6), t - 1.6, 0.25, 0, 0.2)
for d, t in ((4.8, drop), (2.4, fight), (2.4, parade), (1.2, final)):
    put(music, riser(d), t - d, 0.24, 0, 0.3)

# Silence just before each big hit.
for t, d in ((drop, 0.45), (parade, 0.3), (final, 0.3)):
    i, j = int((t - d) * SR), int(t * SR)
    fade = np.minimum(1, np.exp(-np.linspace(0, 9, j - i)))
    for bus in (music, drums):
        bus[:, i:j] *= fade

finish(sys.argv[1])
