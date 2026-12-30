"""The song of the war film: a voice, a flute and plucked strings over a drone, that grow into a battle and end alone again.

96 beats a minute, D minor, up a tone for the breakthrough. Original melody. Timed to war.json or, with FILM=victory, to victory.json.
Usage: FILM=war python3 war_music.py out.wav
"""
from synth import *

BEAT = 0.625
BAR = 4 * BEAT
S8 = BEAT / 2
S16 = BEAT / 4
store = {}


def once(name, *key, make):
    return cached(store, (name, *key), make)


# --- voices -----------------------------------------------------------------------
AH = ((760, 1.0, 110), (1180, 0.62, 130), (2850, 0.30, 190), (3700, 0.22, 230), (4900, 0.08, 300))
OO = ((380, 1.0, 80), (820, 0.35, 110), (2700, 0.07, 200), (3500, 0.05, 230), (4900, 0.02, 300))


def mouth(f, shape):
    return sum(a / (1 + ((f - c) / w) ** 2) for c, a, w in shape) + 0.012


def sing(notes, shape=AH, seed=0, vib=1.0, air=1.0, glide=0.085):
    """One breath: notes are (start, midi, length) in beats, joined by slides as a singer of the subcontinent would."""
    r = np.random.default_rng(100 + seed)
    d = (notes[-1][0] + notes[-1][2]) * BEAT + 0.45
    t = T(d)
    step = np.zeros(len(t)) + notes[0][1] - 1.2
    lift = np.zeros(len(t))
    for i, (b, m, ln) in enumerate(notes):
        a, z = b * BEAT, (b + ln) * BEAT
        k = 1 / (1 + np.exp(-np.clip((t - a - 0.03) / (glide / 4), -40, 40)))
        step += (m - (notes[i - 1][1] if i else notes[0][1] - 1.2)) * k
        # A turn around the note where it is long enough.
        if ln >= 2:
            c = a + 0.55
            step += 1.1 * np.exp(-((t - c) / 0.05) ** 2) - 0.9 * np.exp(-((t - c - 0.13) / 0.05) ** 2)
        lift += np.clip((t - a) / 0.12, 0, 1) * np.clip((z + 0.1 - t) / 0.16, 0, 1) * (t >= a) * (t < z + 0.1) * (0.8 + 0.2 * np.sin(np.pi * np.clip((t - a) / max(z - a, 0.1), 0, 1)))
    lift = np.clip(lift, 0, 1.05)
    w = int(0.05 * SR)
    lift = np.convolve(lift, np.ones(w) / w, 'same')
    slow = np.interp(t, np.linspace(0, d, 9), r.standard_normal(9)) * 0.06
    since = np.zeros(len(t))
    for b, m, ln in notes:
        since = np.where(t >= b * BEAT, t - b * BEAT, since)
    step = step + slow + 0.22 * vib * np.sin(2 * np.pi * (5.3 + 0.2 * seed % 1) * t + seed) * np.clip((since - 0.28) * 2.2, 0, 1)
    f = 440 * 2 ** ((step - 69) / 12)
    ph = 2 * np.pi * np.cumsum(f) / SR + r.random() * 6
    out = np.zeros(len(t))
    for k in range(1, 34):
        fk = f * k
        if fk.min() > 9000:
            break
        out += np.sin(k * ph + r.random() * 6) * mouth(fk, shape) / k ** 0.55 * (fk < 11000)
    noise = r.standard_normal(len(t))
    out += air * (filt(noise, 900, 6500) * 0.05 + filt(noise, 2600, 4200) * 0.05)
    return out * lift * np.clip((d - t) / 0.3, 0, 1)


def flute(notes, seed=0):
    """A bamboo flute: almost a sine, with breath and slides."""
    x = sing(notes, ((500, 1.0, 420), (1500, 0.16, 500)), seed + 40, 1.3, 0, 0.11)
    d = len(x) / SR
    t = T(d)[:len(x)]
    e = np.convolve(np.abs(x), np.ones(2400) / 2400, 'same')
    return filt(x, 200, 3600) + filt(np.random.default_rng(seed).standard_normal(len(x)), 1400, 6500) * e * 0.35


def crowd(notes, shape=AH, n=5, up=0):
    """Many singers, left to right."""
    out = [np.zeros(0), np.zeros(0)]
    for i in range(n):
        x = sing([(b, m + up + (0.07 * (i - n / 2)), ln) for b, m, ln in notes], shape, 7 + i * 3, 0.7, 0.6, 0.12)
        x = np.concatenate([np.zeros(int(0.012 * i * SR)), x])
        p = (i / (n - 1)) if n > 1 else 0.5
        for c, w in ((0, 1 - p), (1, p)):
            y = x * np.sqrt(w)
            if len(out[c]) < len(y):
                out[c] = np.pad(out[c], (0, len(y) - len(out[c])))
            out[c][:len(y)] += y
    return out


# --- strings, plucked and bowed ------------------------------------------------------
def pluck(m, d=1.7, bright=5200, buzz=0.0):
    n = int(round(SR / hz(m)))
    out = np.zeros(int(d * SR) + n)
    b = filt(rng.standard_normal(n * 4), 80, bright)[:n]
    b -= b.mean()
    out[:n] = b / np.abs(b).max()
    for i in range(n, len(out) - n, n):
        last = out[i - n:i]
        out[i:i + n] = 0.996 * (0.66 * last + 0.34 * np.roll(last, 1))
    x = out[:int(d * SR)]
    t = T(d)[:len(x)]
    x = x + filt(x, 180, 900) * 0.8
    if buzz:
        x = x + filt(np.tanh(x * 5), 1800, 7000) * buzz
    return x * np.exp(-t * 1.9) * np.clip((d - t) / 0.08, 0, 1)


def drone(m, d=3.4):
    """The long strings of a tanpura, with the buzz that opens slowly."""
    t = T(d)
    f = hz(m)
    out = np.zeros(len(t))
    for k in range(1, 26):
        c = 0.12 + 0.05 * k
        out += np.sin(2 * np.pi * f * k * t * (1 + 0.00002 * k * k)) / k ** 0.75 * np.exp(-((t - c) / (0.35 + 0.9 / k ** 0.3)) ** 2 * (t < c)) * np.exp(-t * (0.7 + 0.05 * k))
    return out * np.clip(t / 0.01, 0, 1) * np.clip((d - t) / 0.4, 0, 1)


def bow(ch, d, bright=3000, a=0.35):
    x = 0
    for m in ch:
        x = x + saw(hz(m), d, (-9, -3, 4, 10), 0.75)
    t = T(d)
    return filt(x, 110, bright) * adsr(d, min(a, d * 0.3), min(0.6, d * 0.35)) * (1 + 0.05 * np.sin(2 * np.pi * 5 * t)) / len(ch) ** 0.6


def spic(m, d=S16 * 2.2):
    t = T(d)
    return filt(saw(hz(m), d, (-9, 0, 8), 0.95), 170, 4200) * np.clip(t / 0.008, 0, 1) * np.exp(-t * 10)


def key(m, d=3.0):
    """A soft piano."""
    t = T(d)
    f = hz(m)
    x = sum(np.sin(2 * np.pi * f * k * np.sqrt(1 + 0.0004 * k * k) * t) / k ** 1.5 * np.exp(-t * (0.9 + 0.55 * k)) for k in range(1, 11))
    return (x + filt(rng.standard_normal(len(t)), 200, 1800) * np.exp(-t * 90) * 0.12) * np.clip(t / 0.003, 0, 1) * np.clip((d - t) / 0.3, 0, 1)


# --- hand drums --------------------------------------------------------------------------
def tabla_na():
    t = T(0.45)
    return sum(a * np.sin(2 * np.pi * 294 * k * t) * np.exp(-t * q) for k, a, q in ((1, .35, 16), (2, 1, 11), (3, .7, 14), (4, .3, 20))) + filt(rng.standard_normal(len(t)), 1500, 8000) * np.exp(-t * 160) * 0.8


def tabla_ge(bend=1.0):
    t = T(0.6)
    f = 78 + 34 * bend * (1 - np.exp(-t * 9)) + 40 * np.exp(-t * 60)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * 1.2 + filt(rng.standard_normal(len(t)), 100, 900) * np.exp(-t * 60) * 0.4


def tabla_te():
    t = T(0.12)
    return filt(rng.standard_normal(len(t)), 700, 4200) * np.exp(-t * 60)


def dhol_low():
    t = T(0.55)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(66 + 60 * np.exp(-t * 30)) / SR) * np.exp(-t * 8) * 1.8) + filt(rng.standard_normal(len(t)), 90, 700) * np.exp(-t * 28) * 0.8


def dhol_high():
    t = T(0.22)
    return np.sin(2 * np.pi * 330 * t) * np.exp(-t * 34) * 0.5 + filt(rng.standard_normal(len(t)), 900, 6500) * np.exp(-t * 38) * 1.0


NA, GE, GE2, TE, DL, DH, CLAP = tabla_na(), tabla_ge(), tabla_ge(-0.5), tabla_te(), dhol_low(), dhol_high(), clap()

# --- form -------------------------------------------------------------------------------------
DM, BB, F_, C_, GM, A7, DD = (38, (50, 57, 62, 65)), (34, (50, 58, 62, 65)), (29, (53, 57, 60, 65)), (36, (52, 55, 60, 64)), (31, (50, 55, 58, 62)), (33, (49, 57, 61, 64)), (38, (50, 57, 62, 66))
SONG = [DM, BB, F_, C_, GM, DM, BB, A7]
# The melody in four breaths of two bars.
TUNE = [[(0, 69, 2), (2, 74, 1), (3, 76, 1), (4, 77, 2.5), (6.5, 76, .5), (7, 74, .9)],
        [(0, 72, 2), (2, 69, 1), (3, 72, 1), (4, 76, 1.5), (5.5, 74, .5), (6, 72, 1.8)],
        [(0, 74, 1.5), (1.5, 70, .5), (2, 67, 1), (3, 70, 1), (4, 69, 3.6)],
        [(0, 74, 1), (1, 77, 1), (2, 79, 1), (3, 77, 1), (4, 76, 2), (6, 73, 1.8)]]
HIGH = [[(0, 77, 2), (2, 81, 1), (3, 79, 1), (4, 82, 2), (6, 81, 1), (7, 79, .9)],
        [(0, 81, 3), (3, 77, 1), (4, 79, 2), (6, 76, 1.8)],
        [(0, 82, 1.5), (1.5, 81, .5), (2, 79, 1), (3, 82, 1), (4, 81, 3.6)],
        [(0, 77, 1), (1, 79, 1), (2, 82, 2), (4, 81, 2), (6, 85, 1.8)]]
at = lambda n: shots[n]
PARTS = [('w_dawn', 'dawn', 0), ('w_title', 'title', 0), ('i_air', 'india', 0), ('k_air', 'pak', 0), ('b_fox', 'battle', 0), ('n_salvo', 'sea', 0), ('d_map', 'gather', 2), ('d_wall', 'break', 2),
         ('s_shakti', 'space', 2), ('z_quiet', 'order', 0), ('z_hit', 'ash', 0), ('e_end', 'end', 0)]
starts = [at(p[0]) for p in PARTS]


def voice(line, t0, g, up=0, who=0, shape=AH, pan=0.0, send=0.75):
    put(music, once('sing', who, up, str(line), shape is AH, make=lambda: sing([(b, m + up, n) for b, m, n in line], shape, who)), t0, g, pan, send)


def people(line, t0, g, up=0, shape=AH):
    l, r = once('crowd', up, str(line), shape is AH, make=lambda: crowd(line, shape, 5, up))
    put(music, l, t0, g, -0.75, 0.55)
    put(music, r, t0, g, 0.75, 0.55)


def blow(line, t0, g, up=0, pan=-0.15):
    put(music, once('flute', up, str(line), make=lambda: flute([(b, m + up, n) for b, m, n in line])), t0, g, pan, 0.8)


def brass(line, t0, g, up=0):
    for b, m, n in line:
        put(music, once('horn', m + up, n, make=lambda: horn(m + up, n * BEAT * 0.97)), t0 + b * BEAT, g, -0.1, 0.5)


TAAL = 'D.kN.nT.G.kN.nTk'  # sixteen steps of a bar
DHOL = 'L.hL.hL.L.hLhhLh'
RUN = [0, 1, 2, 3, 2, 1, 2, 3, 1, 2, 3, 2, 1, 0, 1, 2]
PICK = [0, None, 2, 1, None, 3, None, 2, 1, None, 2, 0, None, 1, 2, 3]
bars = int(round(TOTAL / BAR))
for b in range(bars):
    t0 = b * BAR
    k = max(i for i, s in enumerate(starts) if s <= t0 + 0.01)
    feel, up = PARTS[k][1], PARTS[k][2]
    n = int(round((t0 - starts[k]) / BAR))
    stop = starts[k + 1] if k + 1 < len(starts) else TOTAL
    length = int(round((stop - starts[k]) / BAR))
    grow = n / max(1, length - 1)
    root, ch = SONG[n % 8]
    if feel == 'end' and n >= length - 2:
        root, ch = DD
    if feel == 'title':
        root, ch = (DM, A7)[n % 2]
    if feel in ('order', 'ash'):
        root, ch = [DM, DM, BB, GM, BB, DM, GM, A7][n % 8]
    root, ch = root + up, tuple(c + up for c in ch)
    half, breath = n % 2, (n // 2) % 4
    first = half == 0 and n + 1 < length

    # The drone runs under every quiet part.
    if feel in ('dawn', 'india', 'pak', 'space', 'order', 'ash', 'end', 'sea'):
        g = {'dawn': 0.13, 'order': 0.12, 'ash': 0.12, 'end': 0.15}.get(feel, 0.09)
        for i, m in enumerate((57, 62, 62, 50)):
            put(music, once('drone', m + up, make=lambda: drone(m + up)), t0 + i * BEAT, g, (-0.4, 0.3, -0.2, 0.1)[i], 0.5)
    # Bowed chords everywhere but the first and the last breath.
    g = {'dawn': 0.02 + 0.05 * grow, 'title': 0.15, 'india': 0.09, 'pak': 0.1, 'battle': 0.12, 'sea': 0.12, 'gather': 0.09 + 0.06 * grow, 'break': 0.15, 'space': 0.13, 'order': 0.03 + 0.07 * grow, 'ash': 0.0 if n < 2 else 0.08, 'end': 0.14}[feel]
    if g:
        put(music, once('bow', ch, feel in ('break', 'battle', 'title'), make=lambda: bow(ch, BAR + 0.5, 4200 if feel in ('break', 'battle', 'title') else 2200)), t0, g, 0.15, 0.55)
        put(music, once('bowlow', root, make=lambda: bow((root + 12, root), BAR + 0.4, 900)), t0, g * 0.9, -0.1, 0.35)

    line, high = TUNE[breath], HIGH[breath]
    if feel == 'dawn':
        if first and n < 6:
            voice([TUNE[0], TUNE[2], TUNE[3]][n // 2], t0, 0.27 + 0.04 * grow, 0, 0, AH)
        if not first and n < 6:
            put(music, once('key', 74, make=lambda: key(74)), t0 + 2 * BEAT, 0.1, 0.3, 0.9)
    elif feel == 'title':
        if first:
            people([(0, 74, 2), (2, 77, 1), (3, 76, 1), (4, 76, 2), (6, 73, 1.8)], t0, 0.16)
            brass([(0, 50, 4), (4, 49, 3.8)], t0, 0.2)
    elif feel == 'india':
        for i, q in enumerate(PICK):
            if q is not None:
                m = ch[q] + 12
                put(music, once('sitar', m, make=lambda: pluck(m, 1.5, 7000, 0.35)), t0 + i * S16, 0.17 * (1.2 if i % 4 == 0 else 0.8), 0.35, 0.35)
        if first:
            blow(line, t0, 0.17, 0)
            if n >= 4:
                voice(line, t0, 0.15, 0, 1)
    elif feel == 'pak':
        for i, q in enumerate(PICK):
            if q is not None:
                m = ch[q]
                put(music, once('rubab', m, make=lambda: pluck(m, 1.2, 3600, 0.08)), t0 + i * S16, 0.27 * (1.25 if i % 4 == 0 else 0.8), -0.3, 0.3)
        if first:
            voice(line, t0, 0.21, -12, 3)
            if n >= 4:
                people(line, t0, 0.07, 0)
    elif feel == 'battle':
        if first:
            people(line, t0, 0.13)
            brass(line, t0, 0.13, -12)
            if n >= 8:
                voice(high, t0, 0.12, 0, 2)
    elif feel == 'sea':
        if first:
            blow(line, t0, 0.2, -12 if n >= 4 else 0)
            voice(high, t0, 0.13, 0, 2, OO)
        put(music, once('bell', ch[2] + 12, make=lambda: bell(ch[2] + 12, 2.2)), t0 + (1.5 if first else 2.5) * BEAT, 0.08, 0.4 if first else -0.4, 0.9)
    elif feel == 'gather':
        if first:
            voice(line, t0, 0.2, up, 1)
    elif feel == 'break':
        if first:
            people(high if n >= 8 else line, t0, 0.15, up)
            voice(high, t0, 0.17, up, 2)
            brass(line, t0, 0.15, up - 12)
    elif feel == 'space':
        if first:
            voice(high, t0, 0.18, up, 4, OO)
        for i in (0, 3, 6, 9, 12):
            m = ch[(i // 3) % 4] + 24
            put(music, once('bell', m, make=lambda: bell(m, 1.8)), t0 + i * S16, 0.05, 0.6 if i % 2 else -0.6, 0.9)
    elif feel == 'order':
        if first:
            voice([TUNE[0], TUNE[2], TUNE[1], TUNE[3]][breath], t0, 0.25, 0 if n < 4 else 0, 0)
            if n >= 4:
                people(TUNE[breath], t0, 0.05 + 0.08 * grow, -12, OO)
        for i in (0, 1.5):
            put(drums, once('heart', make=lambda: filt(taiko(0.62), 20, 180)), t0 + i * S8, 0.75 if i == 0 else 0.5, 0, 0.3)
    elif feel == 'ash':
        if n >= 2 and n % 2 == 0:
            voice(TUNE[2], t0, 0.22, 0, 0)
        if n >= 1:
            put(music, once('key', ch[1] + 12, make=lambda: key(ch[1] + 12)), t0, 0.16, -0.2, 0.9)
            put(music, once('key', ch[3] + 12, make=lambda: key(ch[3] + 12)), t0 + 2 * BEAT, 0.12, 0.2, 0.9)
    elif feel == 'end':
        if first and n < length - 1:
            voice(TUNE[breath] if n < max(2, length - 3) else [(0, 74, 1), (1, 77, 1), (2, 76, 2), (4, 74, 5)], t0, 0.24, 0, 0)
            people(TUNE[breath] if n < max(2, length - 3) else [(0, 74, 1), (1, 77, 1), (2, 76, 2), (4, 74, 5)], t0, 0.09, 0)
        for i, q in enumerate((0, 1, 2, 3, 2, 1, 2, 1)):
            if n < length - 1:
                put(music, once('key', ch[q] + 12, make=lambda: key(ch[q] + 12)), t0 + i * S8, 0.085, -0.2, 0.7)

    # Running strings and the bass drive the fights.
    if feel in ('battle', 'break', 'gather', 'title') or (feel == 'pak' and n >= 4):
        for i in range(16):
            m = ch[RUN[i]] + (12 if feel == 'break' else 0)
            w = (0.06 + 0.1 * grow) if feel == 'gather' else 0.07 if feel == 'pak' else 0.14
            put(music, once('spic', m, make=lambda: spic(m)), t0 + i * S16, w * (1.35 if i % 4 == 0 else 0.8), 0.5 if i % 2 else -0.5, 0.25)
    if feel in ('battle', 'break'):
        for i in (0, 3, 6, 8, 11, 14):
            put(music, once('bass', root + 12, make=lambda: reese(root + 12, S16 * 2.2, 1700)), t0 + i * S16, 0.24, 0, 0.05)

    # Hand drums, then the big ones.
    if feel in ('india', 'pak', 'end') and not (feel == 'end' and n >= length - 2):
        g = 0.42 if feel != 'end' else 0.24
        if not (feel == 'india' and n < 1):
            for i, h in enumerate(TAAL):
                x = {'D': (NA, GE), 'N': (NA,), 'n': (NA,), 'G': (GE2,), 'k': (TE,), 'T': (TE, GE)}.get(h, ())
                for y in x:
                    put(drums, y, t0 + i * S16, g * (0.5 if h in 'kn' else 1) * (0.8 if y is GE or y is GE2 else 0.55), 0.2 if y is NA else -0.2, 0.25)
    if feel in ('pak', 'battle', 'break') or (feel == 'gather' and n >= 1):
        g = {'pak': 0.3 + 0.2 * grow, 'battle': 0.62, 'break': 0.72, 'gather': 0.2 + 0.4 * grow}[feel]
        for i, h in enumerate(DHOL):
            if h == 'L':
                put(drums, DL, t0 + i * S16, g, -0.2, 0.3)
            elif h == 'h':
                put(drums, DH, t0 + i * S16, g * 0.42, 0.3, 0.25)
    if feel in ('battle', 'break'):
        for i in (0, 2):
            put(drums, KICK, t0 + i * BEAT, 0.8)
        for i in (1, 3):
            put(drums, CLAP, t0 + i * BEAT, 0.34, 0, 0.35)
        for i in range(8):
            put(drums, OPEN if i % 2 else HAT, t0 + i * S8, 0.07, 0.3 if i % 2 else -0.3)
        for i in ((0, 6, 12) if first else (0, 8, 12, 14)):
            put(drums, TAIKO, t0 + i * S16, 0.5, 0.15, 0.35)
    if feel == 'sea':
        put(drums, BOOM, t0, 0.4 if first else 0.22, 0, 0.6)
        for i in (3, 6, 11, 14):
            put(drums, TAIKO, t0 + i * S16, 0.17, 0.3 if i % 2 else -0.3, 0.5)
    if feel == 'gather' and n == length - 1:
        for i in range(16):
            put(drums, TAIKO2, t0 + i * S16, 0.1 + 0.5 * (i / 16) ** 1.5, 0.2 if i % 2 else -0.2, 0.3)

# --- turns of the story ------------------------------------------------------------------------------
for k, (name, feel, up) in enumerate(PARTS):
    t = starts[k]
    if feel in ('title', 'battle', 'break', 'end', 'pak', 'india'):
        g = {'title': 1, 'battle': 0.95, 'break': 1.1, 'end': 0.3, 'pak': 0.6, 'india': 0.5}[feel]
        put(drums, BOOM, t, g, 0, 0.45)
        put(drums, CRASH, t, 0.26 * g, 0.2, 0.4)
        if feel in ('title', 'battle', 'break'):
            put(music, braam(38 + up, 3.0), t, 0.42, 0, 0.5)
            put(music, riser(2.5), t - 2.5, 0.2, 0, 0.3)
            put(music, reverse(1.6), t - 1.6, 0.2, 0, 0.3)
for name in ('d_fatah', 'd_s400', 'd_deep', 'b_tanks', 's_shakti'):
    put(drums, BOOM, at(name), 0.8, 0, 0.45)
    put(drums, CRASH, at(name), 0.18, -0.2, 0.4)
# A breath without drums before the largest moments.
for name, d in (('w_title', 0.35), ('b_fox', 0.35), ('d_wall', 0.4), ('d_deep', 0.3), ('z_hit', 1.4)):
    i, j = int((at(name) - d) * SR), int(at(name) * SR)
    fade = np.exp(-np.linspace(0, 9, j - i))
    for bus in (music, drums, wet):
        bus[:, i:j] *= fade

# A large blast rolls out instead of stopping short.
import synth
near = synth.blast
synth.blast = lambda size=1.0: near(size) * np.clip((3.2 - T(3.2)) / 1.2, 0, 1)
finish(sys.argv[1])
