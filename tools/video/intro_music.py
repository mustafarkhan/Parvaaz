"""Original score for the intro: a plucked lute and choir that grow into a full battle theme.

120 beats a minute, D minor, and up a tone for the fight. Timed to intro.json.
Usage: FILM=intro python3 intro_music.py out.wav
"""
from synth import *

BEAT = 0.5
BAR = 4 * BEAT
S16 = BEAT / 4
CLAP = clap()
store = {}


def once(name, *key, make):
    return cached(store, (name, *key), make)


# --- instruments of this score ---------------------------------------------------
def pluck(m, d=1.6):
    """A plucked gut string, close to a rubab: noise that circles in a short loop and grows dull."""
    n = int(round(SR / hz(m)))
    out = np.zeros(int(d * SR) + n)
    burst = filt(rng.standard_normal(n * 4), 80, 5200)[:n]
    burst -= burst.mean()
    out[:n] = burst / np.abs(burst).max()
    for i in range(n, len(out) - n, n):
        last = out[i - n:i]
        out[i:i + n] = 0.996 * (0.62 * last + 0.38 * np.roll(last, 1))
    x = out[:int(d * SR)]
    t = T(d)[:len(x)]
    body = filt(x, 180, 900) * 0.8
    return (x + body) * np.exp(-t * 2.2) * np.clip((d - t) / 0.08, 0, 1)


def choir(ch, d, bright=1.0):
    """Many voices on an open 'ah': detuned saws through the resonances of a mouth."""
    out = 0
    for m in ch:
        t = T(d)
        vib = 1 + 0.005 * np.sin(2 * np.pi * (4.8 + m % 3 * 0.3) * t + m)
        x = 0
        for c in (-14, -5, 6, 15):
            ph = 2 * np.pi * np.cumsum(hz(m) * 2 ** (c / 1200) * vib) / SR + rng.random() * 6
            x = x + sum(np.sin(k * ph) / k for k in range(1, 15))
        out = out + filt(x, 560, 920) + 0.7 * bright * filt(x, 1050, 1500) + 0.25 * bright * filt(x, 2500, 3300) + 0.35 * filt(x, 120, 420)
    return out / len(ch) * adsr(d, min(0.35, d * 0.3), min(0.5, d * 0.35))


def strings(m, d=S16 * 1.9):
    t = T(d)
    return filt(saw(hz(m), d, (-9, 0, 8), 0.95), 170, 4200) * np.clip(t / 0.01, 0, 1) * np.exp(-t * 9)


def low(m, d):
    return np.tanh(saw(hz(m), d, (-7, 0, 7), 0.4) * 1.6) * adsr(d, 0.05, 0.3)


def tom(f):
    t = T(0.55)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.8 * np.exp(-t * 24))) / SR) * np.exp(-t * 9) + filt(rng.standard_normal(len(t)), 300, 2600) * np.exp(-t * 45) * 0.6


TOMS = [tom(f) for f in (150, 118, 92, 70)]

# --- form ---------------------------------------------------------------------------
UP = 2  # the fight and the end are a tone higher
PARTS = [('i_dawn', 'dawn', 0), ('i_burn', 'wake', 0), ('i_title', 'title', 0), ('h_f14', 'hero', 0), ('h_b52', 'bomber', 0), ('r1', 'roll', 0), ('s_qe', 'sea', 0),
         ('l_bavar', 'land', 0), ('l_silo', 'silo', 0), ('l_zem', 'land', 0), ('n_moon', 'night', 0), ('f_cat', 'fight', UP), ('z_logo', 'end', UP)]
DM, BB, GM, A7, F, C = (38, (50, 57, 62, 65)), (34, (50, 58, 62, 65)), (31, (50, 55, 58, 62)), (33, (49, 57, 61, 64)), (29, (48, 57, 60, 65)), (36, (48, 55, 60, 64))
CHORDS = {
    'dawn': [DM, DM, BB], 'wake': [DM, DM, BB, GM, A7], 'title': [DM, BB], 'hero': [DM, BB, GM, A7, DM, BB, F, C], 'bomber': [GM, BB, GM, A7], 'roll': [DM, GM, A7],
    'sea': [DM, F, C, GM, BB, F, GM, A7], 'land': [DM, BB, GM, A7, DM], 'silo': [DM, DM, A7], 'night': [BB, C, DM, A7],
    'fight': [DM, BB, GM, A7, DM, BB, F, C, GM, A7], 'end': [DM, BB, F, DM, DM],
}
# The theme: beat, note, length. Two halves of four bars.
THEME = [(0, 62, 1.5), (1.5, 65, 0.5), (2, 69, 2), (4, 70, 1.5), (5.5, 69, 0.5), (6, 67, 1), (7, 65, 1), (8, 67, 1.5), (9.5, 70, 0.5), (10, 74, 2), (12, 73, 1.5), (13.5, 70, 0.5), (14, 69, 2),
         (16, 74, 1.5), (17.5, 72, 0.5), (18, 69, 2), (20, 70, 1.5), (21.5, 74, 0.5), (22, 77, 2), (24, 76, 1), (25, 74, 1), (26, 72, 2), (28, 76, 1.5), (29.5, 72, 0.5), (30, 67, 2)]
SEA = [(0, 69, 4), (4, 72, 3), (7, 70, 1), (8, 67, 4), (12, 70, 3), (15, 69, 1), (16, 74, 4), (20, 72, 3), (23, 77, 1), (24, 74, 4), (28, 73, 4)]
LAND = [(0, 62, 1), (1, 63, 0.5), (1.5, 62, 1.5), (3, 60, 1), (4, 62, 1), (5, 65, 0.5), (5.5, 63, 0.5), (6, 62, 2), (8, 67, 1), (9, 65, 0.5), (9.5, 63, 0.5), (10, 62, 2), (12, 61, 2), (14, 64, 2), (16, 62, 4)]
LUTE = [0, None, 1, 0, None, 2, 1, None, 3, 2, None, 1, 2, None, 1, 0]
RUN = [0, 1, 2, 1, 3, 1, 2, 1, 0, 1, 2, 1, 3, 2, 1, 2]
GROOVE = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 2, 0]
CHASE = [1, 1, 0, 1, 1, 0, 1, 2, 1, 1, 0, 1, 2, 0, 1, 2]
starts = [shots[p[0]] for p in PARTS]


def tune(notes, start, stop, g, voices, up=0):
    """`voices` says who sings: h horns, l lead, c choir, p lute."""
    span = 16 if max(n[0] for n in notes) < 16.01 else 32
    at = start
    while at < stop - 0.1:
        for beat, m, d in notes:
            when = at + beat * BEAT
            if when >= stop - 0.05:
                continue
            m2 = m + up
            d2 = min(d * BEAT, stop - when) * 0.97
            if 'h' in voices:
                put(music, once('horn', m2 - 12, round(d2, 2), make=lambda: horn(m2 - 12, d2)), when, g, -0.15, 0.5)
                put(music, once('horn', m2, round(d2, 2), make=lambda: horn(m2, d2)), when, g * 0.45, 0.2, 0.6)
            if 'l' in voices:
                put(music, once('lead', m2 + 12, round(d2, 2), make=lambda: lead(m2 + 12, d2)), when, g * 0.5, 0.12, 0.7)
            if 'c' in voices:
                put(music, once('sing', m2, round(d2, 2), make=lambda: choir((m2, m2 + 12), d2 + 0.25)), when, g * 0.9, 0, 0.8)
            if 'p' in voices:
                put(music, once('pluck', m2, make=lambda: pluck(m2)), when, g * 1.7, -0.2, 0.5)
        at += span * BEAT


for k, (shot, feel, up) in enumerate(PARTS):
    start, stop = starts[k], starts[k + 1] if k + 1 < len(PARTS) else TOTAL
    bars = int(round((stop - start) / BAR))
    for b in range(bars):
        t0 = start + b * BAR
        root, ch = CHORDS[feel][b % len(CHORDS[feel])]
        root, ch = root + up, tuple(m + up for m in ch)
        grow = (b + 1) / bars
        calm = feel in ('dawn', 'night')

        # Voices hold the chords.
        g = {'dawn': 0.05 + 0.05 * grow, 'wake': 0.07 + 0.05 * grow, 'title': 0.17, 'hero': 0.07, 'bomber': 0.12, 'roll': 0.1, 'sea': 0.15, 'land': 0.09, 'silo': 0.08 + 0.1 * grow, 'night': 0.11, 'fight': 0.12, 'end': 0.17}[feel]
        long = BAR + 0.5
        put(music, once('choir', ch, calm, make=lambda: choir(ch, long, 0.5 if calm else 1)), t0, g, 0, 0.7)
        put(music, once('low', root, make=lambda: low(root, BAR)), t0, 0.1 if calm else 0.13)

        # The lute: alone at first, then riding on top.
        if feel in ('dawn', 'wake', 'hero', 'land', 'night', 'fight') and not (feel == 'dawn' and b == 0):
            for i, n in enumerate(LUTE):
                if n is None or (feel == 'dawn' and i % 8 not in (0, 3, 6)):
                    continue
                m = ch[n] + (12 if feel in ('hero', 'fight') else 0)
                put(music, once('pluck', m, make=lambda: pluck(m)), t0 + i * S16, {'dawn': 0.3, 'wake': 0.3, 'hero': 0.22, 'land': 0.2, 'night': 0.34, 'fight': 0.2}[feel] * (1.25 if i % 8 == 0 else 0.85), 0.35 if i % 2 else -0.3, 0.5)

        # Fast strings.
        if feel in ('title', 'hero', 'bomber', 'roll', 'sea', 'fight', 'end') or (feel == 'wake' and b >= 2):
            s = 0.17 * (grow if feel in ('wake', 'roll') else 1) * (0.8 if feel == 'sea' else 1)
            for i in range(16):
                m = ch[RUN[i]] + (12 if feel in ('fight', 'end', 'roll', 'title') else 0)
                put(music, once('str', m, make=lambda: strings(m)), t0 + i * S16, s * (1.3 if i % 4 == 0 else 0.8), 0.5 if i % 2 else -0.5, 0.3)

        # Bass and drums.
        if feel == 'dawn':
            put(drums, BOOM, t0, 0.35 * grow, 0, 0.5)
        elif feel == 'wake':
            # A heartbeat, then a roll into the title.
            for i, w in ((0, 1), (3, 0.55), (8, 0.8), (11, 0.45)):
                put(drums, TAIKO, t0 + i * S16, 0.55 * w, 0, 0.4)
            put(drums, BOOM, t0, 0.45 + 0.3 * grow, 0, 0.4)
            if b == bars - 1:
                for i in range(12):
                    put(drums, TOMS[i // 4 % 4], t0 + i * S16, 0.15 + 0.045 * i, 0.4 - i * 0.07, 0.3)
        elif feel == 'night':
            put(drums, BOOM, t0, 0.35, 0, 0.6)
            if b == bars - 1:
                for i in range(12):
                    put(drums, SNARE if i % 2 else TAIKO, t0 + i * S16, 0.08 + 0.04 * i, 0, 0.3)
        elif feel == 'silo':
            for i, w in ((0, 1), (6, 0.6), (8, 0.8), (14, 0.6)):
                put(drums, TAIKO, t0 + i * S16, 0.7 * w, 0.2, 0.5)
            put(drums, BOOM, t0, 0.9, 0, 0.5)
        elif feel in ('sea', 'bomber', 'title'):
            # Half time: huge and slow.
            put(drums, KICK, t0, 1.05)
            put(drums, KICK, t0 + 7 * S16, 0.6)
            put(drums, CLAP, t0 + 8 * S16, 0.6, 0, 0.6)
            put(drums, SNARE, t0 + 8 * S16, 0.55, 0, 0.6)
            for i, w in ((0, 1), (3, 0.5), (6, 0.6), (10, 0.5), (12, 0.6), (14, 0.5), (15, 0.4)):
                put(drums, TAIKO if i % 4 == 0 else TAIKO2, t0 + i * S16, 0.5 * w, 0.3 if i % 4 else -0.2, 0.4)
            for i in range(8):
                put(drums, HAT, t0 + i * 2 * S16, 0.05, 0.3 if i % 2 else -0.3)
            for i in (0, 6, 8, 14):
                m = root + (12 if root < 34 else 0)
                put(music, once('growl', m, make=lambda: reese(m, S16 * 5, 1900)), t0 + i * S16, 0.27)
        else:
            chase = feel in ('fight', 'end', 'roll')
            for i in range(16):
                w = (CHASE if chase else GROOVE)[i]
                if w:
                    m = root + 12 * (w - 1) + (12 if root < 34 else 0)
                    put(music, once('bass', m, chase, make=lambda: reese(m, S16 * 1.7, 3200 if chase else 2300)), t0 + i * S16, 0.31)
                put(drums, OPEN if i % 4 == 2 else HAT, t0 + i * S16, 0.11 if i % 4 == 2 else 0.05, 0.3 if i % 2 else -0.25)
            for i in range(0, 16, 4):
                put(drums, KICK, t0 + i * S16, 1.0)
            for i in (4, 12):
                put(drums, CLAP, t0 + i * S16, 0.55, 0, 0.35)
                put(drums, SNARE, t0 + i * S16, 0.35, 0, 0.3)
            for i, w in ((0, 1), (3, 0.6), (6, 0.7), (11, 0.6), (14, 0.7)):
                put(drums, TAIKO2 if i % 2 else TAIKO, t0 + i * S16, 0.42 * w, 0.3 if i % 2 else -0.3, 0.3)
            if b % 4 == 3 or b == bars - 1:
                for i in range(12, 16):
                    put(drums, TOMS[i - 12], t0 + i * S16, 0.55, 0.45 - 0.3 * (i - 12), 0.3)

    # Tunes.
    if feel == 'dawn':
        tune([(4, 69, 1.5), (5.5, 70, 0.5), (6, 69, 1), (7, 65, 1), (8, 67, 1), (9, 65, 1), (10, 62, 2)], start, stop, 0.16, 'p')
    elif feel == 'title':
        tune(THEME, start, stop, 0.2, 'hlc', up)
    elif feel == 'hero':
        tune(THEME, start, stop, 0.15, 'hl', up)
    elif feel in ('sea', 'bomber'):
        tune(SEA, start, stop, 0.17, 'hc', up)
    elif feel == 'land':
        tune(LAND, start, stop, 0.17, 'hp' if k == 7 else 'hpl', up)
    elif feel == 'night':
        tune([(n, m + 0, d) for n, m, d in [(0, 74, 1.5), (1.5, 72, 0.5), (2, 70, 2), (4, 72, 1.5), (5.5, 70, 0.5), (6, 67, 2), (8, 69, 1.5), (9.5, 67, 0.5), (10, 65, 2), (12, 64, 1), (13, 65, 1), (14, 61, 2)]], start, stop, 0.15, 'cp', up)
    elif feel == 'fight':
        tune(THEME, start, stop, 0.19, 'hlc', up)
    elif feel == 'end':
        tune(THEME[:13], start, start + 6, 0.2, 'hlc', up)
        # The last chord turns bright.
        for m in (52, 59, 64, 68, 71):
            put(music, horn(m, 3.6), start + 6, 0.12, 0, 0.8)
        put(music, choir((52, 59, 64, 68, 76), 3.8), start + 6, 0.24, 0, 0.9)

    # The turn into each part.
    heavy = feel in ('title', 'hero', 'sea', 'silo', 'fight', 'end')
    if feel not in ('dawn', 'wake', 'night'):
        root = CHORDS[feel][0][0] + up
        put(music, braam(root - 12, 2.6), start, 0.42 if heavy else 0.27, 0, 0.6)
        put(drums, BOOM, start, 1.05 if heavy else 0.6, 0, 0.4)
        put(drums, CRASH, start, 0.3 if heavy else 0.18, 0.2, 0.3)
    if heavy:
        put(music, riser(2.0), start - 2.0, 0.26, 0, 0.3)
        put(music, reverse(1.0), start - 1.0, 0.16)

# A hit on each jet of the fast run, and on each new hero.
for k in range(12):
    t = shots[f'r{k + 1}']
    put(drums, TOMS[k % 4], t, 0.7, 0.3 if k % 2 else -0.3, 0.3)
    put(music, once('stab', k // 4, make=lambda: braam(CHORDS['roll'][min(2, k // 4)][0], 0.5)), t, 0.26, 0, 0.3)
for name in ('h_j20', 'h_kf21', 'h_su57', 'h_h6k', 's_ind', 's_salvo', 's_sub', 'l_helo', 'l_tank'):
    put(drums, BOOM, shots[name], 0.55, 0, 0.4)
    put(drums, CRASH, shots[name], 0.14, -0.2, 0.3)

# Silence just before each big hit.
for name, d in (('i_title', 0.45), ('s_qe', 0.2), ('l_silo', 0.25), ('f_cat', 0.4), ('z_logo', 0.35)):
    i, j = int((shots[name] - d) * SR), int(shots[name] * SR)
    fade = np.exp(-np.linspace(0, 9, j - i))
    for bus in (music, drums):
        bus[:, i:j] *= fade

finish(sys.argv[1])
