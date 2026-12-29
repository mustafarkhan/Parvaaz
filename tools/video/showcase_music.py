"""Original score for the long demo: a slow-burning march in D minor at 100 beats a minute, timed to showcase.json.

Usage: FILM=showcase python3 showcase_music.py out.wav
"""
from synth import *

BEAT = 0.6
BAR = 4 * BEAT
S16 = BEAT / 4
bars = int(round(TOTAL / BAR))
CLAP = clap()
# Each part of the film has its own feel, from its first shot until the next part.
PARTS = [('a_fleet', 'intro'), ('a_title', 'title'), ('k_cn', 'march'), ('b_run', 'drive'), ('w_dawn', 'air'), ('d_fox', 'fight'), ('e_sam', 'dark'),
         ('f_tanks', 'march'), ('g_boats', 'drive'), ('h_buoy', 'deep'), ('i_wing', 'fight'), ('j_missions', 'march'), ('z_end', 'end')]
starts = [(shots[k], feel) for k, feel in PARTS]
part = lambda t: [p for p in starts if p[0] <= t + 0.01][-1]

# D minor. Eight bars, then the same with a brighter turn.
PROG = [(26, (50, 57, 62, 65)), (22, (50, 58, 62, 65)), (29, (48, 57, 60, 65)), (24, (48, 55, 60, 64)),
        (26, (50, 57, 62, 65)), (31, (50, 55, 58, 62)), (22, (50, 58, 62, 65)), (33, (49, 57, 61, 64))]
store = {}


def once(name, *key, make):
    return cached(store, (name, *key), make)


def pad(ch, bright, d=BAR + 0.6):
    return filt(sum(saw(hz(m), d, (-12, -4, 5, 13), 0.5) for m in ch), 100, bright) * adsr(d, 0.4, 0.6)


def strings(m, d=S16 * 1.9):
    """A short bowed note for the running figure."""
    t = T(d)
    return filt(saw(hz(m), d, (-8, 0, 9), 0.9), 160, 3600) * np.clip(t / 0.012, 0, 1) * np.exp(-t * 9)


def ping():
    """A sonar pulse and its echo."""
    t = T(2.4)
    return np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 3.2) * np.clip(t / 0.004, 0, 1) + 0.35 * np.sin(2 * np.pi * 1180 * np.maximum(t - 0.9, 0)) * np.exp(-np.maximum(t - 0.9, 0) * 4) * (t > 0.9)


PING = ping()
RUN = [0, 2, 1, 2, 3, 2, 1, 2, 0, 2, 1, 2, 3, 2, 3, 1]
GROOVE = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 2, 0]
FAST = [1, 0, 1, 1, 0, 1, 2, 0, 1, 1, 0, 1, 2, 0, 1, 2]

# Half bars, because some shots change in the middle of a bar.
for h in range(int(round(TOTAL / (BAR / 2)))):
    t0 = h * BAR / 2
    b, second = h // 2, h % 2
    root, ch = PROG[b % 8]
    begin, feel = part(t0)
    soft = feel in ('intro', 'air', 'deep')
    grow = min(1, 0.3 + 0.7 * t0 / shots['a_title']) if feel == 'intro' else 1
    if not second:
        bright = 800 if feel in ('intro', 'deep') else 1500 if feel == 'air' else 2300
        put(music, once('pad', b % 8, bright, make=lambda: pad(ch, bright)), t0, (0.11 if soft else 0.08) * grow, 0, 0.5)
    # Running strings everywhere except under water.
    if feel != 'deep' and t0 >= BAR * 2 - 0.01:
        up = 12 if feel in ('fight', 'end', 'title') else 0
        for i in range(8):
            m = ch[RUN[second * 8 + i]] + up
            put(music, once('str', m, make=lambda: strings(m)), t0 + i * S16, (0.17 if soft else 0.14) * grow * (1.3 if i % 4 == 0 else 0.8), 0.5 if i % 2 else -0.5, 0.3)
    if feel == 'intro':
        if not second:
            put(drums, BOOM, t0, 0.3 + 0.4 * grow, 0, 0.4)
        if t0 >= 4 * BAR - 0.01:
            for i in range(8):
                put(drums, TAIKO, t0 + i * S16, 0.05 + 0.2 * (t0 + i * S16 - 4 * BAR) / (2 * BAR), 0.2, 0.4)
    elif feel == 'deep':
        if not second:
            put(drums, BOOM, t0, 0.55, 0, 0.6)
            put(music, PING, t0 + BEAT, 0.16, -0.3 if b % 2 else 0.3, 0.9)
            put(music, once('sub', root, make=lambda: saw(hz(root + 12), BAR, (-6, 6), 0.1) * adsr(BAR, 0.3, 0.5)), t0, 0.16)
        put(drums, TAIKO, t0 + 3 * S16, 0.16, 0.3, 0.6)
    elif feel == 'air':
        if not second:
            put(drums, BOOM, t0, 0.5, 0, 0.4)
            put(music, once('sub', root, make=lambda: saw(hz(root + 12), BAR, (-6, 6), 0.1) * adsr(BAR, 0.3, 0.5)), t0, 0.16)
        for i in (0, 3, 6):
            put(drums, TAIKO, t0 + i * S16, 0.22, -0.2, 0.4)
        for i in range(4):
            put(drums, HAT, t0 + i * 2 * S16, 0.05, 0.3 if i % 2 else -0.3)
    elif feel in ('march', 'dark'):
        # A slow heavy tread with drum rolls.
        for i, w in ((0, 1.0), (3, 0.5), (4, 0.7), (6, 0.6), (7, 0.45)):
            put(drums, TAIKO if i % 4 == 0 else TAIKO2, t0 + i * S16, 0.62 * w, -0.25 if i % 3 else 0.25, 0.35)
        put(drums, KICK, t0, 0.9)
        if second:
            put(drums, CLAP, t0, 0.42, 0, 0.45)
        for i in range(8):
            put(drums, SNARE, t0 + i * S16, 0.05 + (0.06 if i in (0, 3, 6) else 0), 0.15, 0.2)
        for i in (0, 3, 6):
            m, long = root + 12, feel == 'dark'
            put(music, once('st', m, long, make=lambda: reese(m, S16 * 2.4, 1500 if long else 2300)), t0 + i * S16, 0.34)
    else:
        quick = feel in ('fight', 'end')
        for i in range(8):
            w = (FAST if quick else GROOVE)[second * 8 + i]
            if w:
                m = root + 12 * w
                put(music, once('bass', m, quick, make=lambda: reese(m, S16 * 1.7, 3000 if quick else 2000)), t0 + i * S16, 0.33)
            put(drums, OPEN if i % 4 == 2 else HAT, t0 + i * S16, 0.11 if i % 4 == 2 else 0.055, 0.3 if i % 2 else -0.25)
        for i in ((0, 4) if quick else (0, 6)):
            put(drums, KICK, t0 + i * S16, 1.0)
        put(drums, CLAP, t0 + (4 if quick else 0) * S16, 0.5 if quick or second else 0, 0, 0.35)
        put(drums, TAIKO, t0, 0.4, 0.2, 0.3)

# The theme: low horns answer the high lead.
THEME = [(0, 62, 3), (3, 65, 1), (4, 70, 2.5), (6.5, 69, 1.5), (8, 72, 3), (11, 69, 1), (12, 67, 2), (14, 64, 2),
         (16, 62, 3), (19, 65, 1), (20, 67, 2.5), (22.5, 70, 1.5), (24, 74, 4), (28, 73, 3)]
SING = {'title': (0.13, 0), 'march': (0.13, None), 'drive': (0.11, 12), 'fight': (0.13, 12), 'end': (0.16, 12), 'dark': (0.12, None), 'air': (0.07, 12)}
for k, (start, feel) in enumerate(starts):
    stop = starts[k + 1][0] if k + 1 < len(starts) else TOTAL - 2.2
    if feel not in SING:
        continue
    g, up = SING[feel]
    # Notes follow the chords, which run on from the start of the film.
    at = 0.0
    while at < stop:
        for beat, m, d in THEME:
            when = at + beat * BEAT
            if start - 0.01 <= when < stop - 0.05:
                d2 = min(d * BEAT, stop - when) * 0.98
                put(music, horn(m - 12, d2), when, g * (1.2 if up is None else 0.8), -0.1, 0.5)
                if up is not None:
                    put(music, lead(m + up - 12, d2), when, g * 0.75, 0.1, 0.6)
        at += 32 * BEAT

for k, (t, feel) in enumerate(starts):
    heavy = feel in ('title', 'fight', 'end') or k in (7,)
    root = PROG[int(t / BAR + 0.01) % 8][0]
    if feel != 'intro':
        put(music, braam(root + (12 if root < 26 else 0), 2.6), t, 0.46 if heavy else 0.3, 0, 0.6)
    put(drums, BOOM, t, 1.0 if heavy else 0.6, 0, 0.4)
    if heavy:
        put(drums, CRASH, t, 0.28, 0.2, 0.3)
        put(music, riser(2.4), t - 2.4, 0.24, 0, 0.3)
for t in (shots['a_cat'], shots['f_ballistic'], shots['g_strike'], shots['i_swarm']):
    put(drums, BOOM, t, 0.7, 0, 0.4)

# Silence just before each big hit.
for name, d in (('a_title', 0.4), ('d_fox', 0.3), ('i_wing', 0.3), ('z_end', 0.4)):
    i, j = int((shots[name] - d) * SR), int(shots[name] * SR)
    fade = np.exp(-np.linspace(0, 9, j - i))
    for bus in (music, drums):
        bus[:, i:j] *= fade

finish(sys.argv[1])
