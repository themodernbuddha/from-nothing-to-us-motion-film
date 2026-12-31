"""From Nothing to Us (code-only cut) — synthesized score and sound design keyed to the narration cue sheet.

Reads film2/cues.js (word timings) and any narration files given, writes audio/v2/mix_<narration>.wav
(48 kHz stereo, 90.000 s). The last 12 frames are digital silence.
"""
import json, re, subprocess, sys
import numpy as np
from pathlib import Path

SR, DUR = 48000, 90.0
N = int(SR * DUR)
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio" / "v2"
T = np.arange(N) / SR
rng = np.random.default_rng(1515)

# ---------------------------------------------------------------- cue sheet
CUES = json.loads(re.search(r"FILM\.CUES = (\{.*\});?\s*$", (ROOT / "film2" / "cues.js").read_text(), re.S).group(1))
S = [s["start"] / 24 for s in CUES["scenes"]]  # scene starts in seconds


def w(line, word, n=0):
    """Start time of the n-th occurrence of `word` in narration line `line` (1-based)."""
    hits = [x["t0"] for x in CUES["lines"][line - 1]["words"] if x["w"].lower().strip(".,?!:;…") .startswith(word)]
    return hits[n]


# ---------------------------------------------------------------- dsp helpers
def place(buf, sig, t):
    i = int(t * SR)
    if sig.ndim == 1:
        sig = np.stack([sig, sig])
    j = min(N, i + sig.shape[1])
    if j > i >= 0:
        buf[:, i:j] += sig[:, : j - i]


def filt(x, lo=None, hi=None, order=2):
    X = np.fft.rfft(x, axis=-1)
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR)
    g = np.ones_like(f)
    if hi:
        g /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        g /= np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(X * g, x.shape[-1], axis=-1)


def noise(n, ch=2):
    return rng.standard_normal((ch, n)) if ch > 1 else rng.standard_normal(n)


def shape(n, pts, vals):
    return np.interp(np.linspace(0, 1, n), pts, vals)


def envT(times, vals):
    return np.interp(T, times, vals)


def note(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def reverb(x, secs=4.5, damp=3500, pre=0.02, seed=3):
    """Stereo convolution reverb with a decorrelated, darkening noise tail."""
    r = np.random.default_rng(seed)
    n = int(secs * SR)
    tt = np.arange(n) / SR
    ir = r.standard_normal((2, n)) * np.exp(-tt * 6.9 / secs)
    # darker as it decays: blend a low-passed copy in over time
    lo = filt(ir, hi=damp * 0.35)
    k = np.clip(tt / secs * 1.6, 0, 1)
    ir = ir * (1 - k) + lo * k
    ir = filt(ir, hi=damp, lo=60)
    ir[:, : int(pre * SR)] = 0
    ir /= np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))
    L = 1 << int(np.ceil(np.log2(x.shape[1] + n)))
    X = np.fft.rfft(x, L, axis=-1)
    y = np.fft.irfft(X * np.fft.rfft(ir, L, axis=-1), L, axis=-1)[:, : x.shape[1]]
    return y


def pan(sig, p):
    """Constant-power pan, p in [-1, 1]."""
    a = (p + 1) * np.pi / 4
    return np.stack([sig * np.cos(a), sig * np.sin(a)])


# ---------------------------------------------------------------- instruments
def pad(buf, notes, t0, t1, amp, att=2.5, rel=3.0, bright=1600, voices=3, width=0.6):
    """Warm detuned additive pad with a slow breathing filter."""
    n = int((t1 - t0 + rel) * SR)
    tt = np.arange(n) / SR
    e = np.clip(tt / att, 0, 1) ** 1.6 * np.clip((t1 - t0 + rel - tt) / rel, 0, 1) ** 1.3
    out = np.zeros((2, n))
    for m in notes:
        f0 = note(m)
        for v in range(voices):
            det = (v - (voices - 1) / 2) * 0.09
            ph = rng.random() * 6.28
            y = np.zeros(n)
            for k in range(1, 9):
                fk = f0 * k * 2 ** (det / 12)
                if fk > 9000:
                    break
                # partial rolloff depends on a slowly breathing cutoff
                cut = bright * (1 + 0.35 * np.sin(2 * np.pi * 0.07 * tt + ph))
                y += np.sin(2 * np.pi * fk * tt + ph * k) / k ** 1.15 / np.sqrt(1 + (fk / cut) ** 4)
            out += pan(y, (v / max(1, voices - 1) * 2 - 1) * width)
    place(buf, out * e * amp / (len(notes) * voices), t0)


def bell(buf, t0, m, amp, dec=2.5, p=0.0, ratios=((1, 1), (2.0, .35), (3.01, .18), (4.2, .1), (5.43, .06))):
    n = int(min(DUR - t0, dec * 3) * SR)
    if n <= 0:
        return
    tt = np.arange(n) / SR
    f = note(m)
    y = sum(a * np.sin(2 * np.pi * f * r * tt) * np.exp(-tt * r ** 0.7 / dec) for r, a in ratios)
    y *= np.clip(tt / 0.002, 0, 1)
    place(buf, pan(y * amp, p), t0)


def glass(buf, t0, m, amp, dec=4.0, p=0.0):
    """Bowed-glass tone: slow attack, inharmonic shimmer."""
    n = int(min(DUR - t0, dec * 2) * SR)
    tt = np.arange(n) / SR
    f = note(m)
    y = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.004 * tt) + 0.12 * np.sin(2 * np.pi * f * 3.98 * tt))
    y *= (1 + 0.15 * np.sin(2 * np.pi * 4.3 * tt)) * np.clip(tt / 0.35, 0, 1) * np.exp(-tt / dec)
    place(buf, pan(y * amp, p), t0)


def swell(buf, t0, t1, lo, hi, amp, peak=0.6, curve=1.5):
    n = int((t1 - t0) * SR)
    x = filt(noise(n), lo=lo, hi=hi)
    e = shape(n, [0, peak, 1], [0, 1, 0]) ** curve
    place(buf, x * e * amp, t0)


def riser(buf, t0, t1, f0, f1, amp, lo=300, hi=6000):
    """Noise riser with a sweeping band-pass, plus a pitched sine glide."""
    n = int((t1 - t0) * SR)
    tt = np.arange(n) / SR
    x = noise(n)
    # sweep by crossfading a stack of fixed bands
    bands = np.geomspace(lo, hi, 7)
    pos = np.linspace(0, len(bands) - 1, n)
    y = np.zeros((2, n))
    for i, fc in enumerate(bands):
        g = np.clip(1 - np.abs(pos - i), 0, 1)
        y += filt(x, lo=fc * 0.7, hi=fc * 1.4) * g
    f = np.geomspace(f0, f1, n)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4
    e = (tt / tt[-1]) ** 2.2 * np.clip((tt[-1] - tt) / 0.03, 0, 1)
    place(buf, (y + tone) * e * amp, t0)


def boom(buf, t0, amp, f0=58, f1=24, dec=2.2, air=0.5, airhi=1400):
    n = int(min(DUR - t0, dec * 3.5) * SR)
    tt = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-tt * 3)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / dec)
    a = filt(noise(n), hi=airhi) * np.exp(-tt / (dec * 0.35)) * air
    y = (body + a) * np.clip(tt / 0.006, 0, 1)
    place(buf, y * amp, t0)


def tick(buf, t0, amp, f=4200, dec=0.0035, p=0.0):
    n = int(0.04 * SR)
    tt = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * tt) * np.exp(-tt / dec) + 0.3 * rng.standard_normal(n) * np.exp(-tt / (dec * 0.4))
    place(buf, pan(y * amp, p), t0)


def whoosh(buf, t0, dur, amp, lo=200, hi=3000, p0=-0.6, p1=0.6):
    n = int(dur * SR)
    x = filt(noise(n, 1), lo=lo, hi=hi)
    e = shape(n, [0, 0.55, 1], [0, 1, 0]) ** 2
    pp = np.linspace(p0, p1, n)
    a = (pp + 1) * np.pi / 4
    place(buf, np.stack([x * np.cos(a), x * np.sin(a)]) * e * amp, t0)


def crackle(buf, t0, t1, rate, amp, lo=800, hi=7000):
    n = int((t1 - t0) * SR)
    imp = np.zeros((2, n))
    k = rng.poisson(rate * (t1 - t0))
    idx = rng.integers(0, n, (2, k))
    for c in range(2):
        imp[c, idx[c]] = rng.standard_normal(k) * rng.random(k) ** 3
    y = filt(imp, lo=lo, hi=hi)
    place(buf, y * shape(n, [0, .15, .85, 1], [0, 1, 1, 0]) * amp, t0)


def bubble(buf, t0, amp, p=0.0):
    n = int(0.08 * SR)
    tt = np.arange(n) / SR
    f = (500 + 900 * rng.random()) * (1 + 6 * tt)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.018) * np.clip(tt / 0.002, 0, 1)
    place(buf, pan(y * amp, p), t0)


def heartbeat(buf, t0, amp, f=52):
    for dt, a in ((0, 1.0), (0.24, 0.6)):
        n = int(0.5 * SR)
        tt = np.arange(n) / SR
        y = np.sin(2 * np.pi * f * tt * (1 - 0.3 * tt)) * np.exp(-tt / 0.09) * np.clip(tt / 0.008, 0, 1)
        place(buf, y * amp * a, t0 + dt)


# ---------------------------------------------------------------- score
def build_score():
    s = np.zeros((2, N))
    # sub drone: present from the first frame, breathes with the story, gone before the silent tail
    imp, tand = w(1, 'nothing') - .10, w(1, 'and')
    dark, grav, lit, scat = w(8, 'darkness'), w(8, 'gravity'), w(8, 'lit'), w(9, 'scattered')
    level = [(0, .75), (imp - .07, 1), (imp + .01, .02), (tand - .04, .02), (tand + .08, .8), (S[1] + 1, .5), (S[2] - .5, .25), (S[2] + .1, .95), (S[3], .75), (S[5], .85),
             (w(7, 'light') - .1, .85), (w(7, 'light') + .9, .5), (S[7], .4), (dark - .1, .07), (grav - .05, .09), (grav + 1.1, .6), (lit, .9), (S[8] + 1, .75), (w(9, 'died'), .95),
             (scat - .07, .4), (scat + .06, .95), (S[9] + 1, .6), (S[11], .65), (w(12, 'life'), .8), (S[12], .6), (S[13], .7), (w(14, 'why'), .85), (S[14] + .6, .45), (w(15, 'but'), .6),
             (w(15, 'if'), .5), (w(15, 'what'), .3), (88.9, .18), (89.3, 0)]
    assert all(a[0] < b[0] for a, b in zip(level, level[1:])), 'drone levels out of order'
    dr = envT(*zip(*level))
    for m, a in ((26, 1.0), (38, .55), (45, .3), (50, .12)):
        ph = rng.random() * 6
        y = np.sin(2 * np.pi * note(m) * T + ph + 0.4 * np.sin(2 * np.pi * 0.05 * T))
        s += pan(y * a * dr * 0.07, (rng.random() - .5) * .4)
    # harmonic arc: D minor stillness → open, warm Fmaj / Bb colours → unresolved suspended ending
    chords = [
        (S[1] + .5, S[2], [62, 69], 0.5, 900),                        # 02  a thin open fifth, high and cold
        (S[2] + 1.2, S[3] + 1, [38, 50, 57, 62, 69], 1.0, 1400),      # 03  full D5 after the bang
        (S[3], S[4] + 1, [46, 53, 57, 62, 65], 0.9, 1500),            # 04  Bbmaj7 — space opening
        (S[4], S[5] + .5, [41, 53, 57, 60, 64], 0.85, 1900),          # 05  Fmaj7
        (S[5], S[6] + .5, [43, 50, 58, 62, 65], 0.8, 1100),           # 06  Gm (muffled plasma)
        (S[6], w(7, 'light') - .3, [45, 52, 57, 60, 64], 0.75, 1200), # 07  Am7, then opens
        (w(7, 'light') - .3, S[7] - .1, [41, 53, 60, 64, 69], 1.0, 2600, 1.4),  # 07  F(add9) as light is released; gone by 'darkness'
        (w(8, 'gravity') - .1, S[8] + 1, [38, 50, 57, 60, 65], .75, 1100),  # 08  after darkness: Dm7 returns
        (S[8], w(9, 'died') + .3, [46, 53, 58, 62, 65], .9, 1700),    # 09  Bb
        (w(9, 'scattered'), S[9] + 1, [48, 55, 62, 64, 67], .95, 2600),  # 09  C add9 shimmer
        (S[9], S[10] + 1, [41, 53, 60, 64, 67, 72], 1.0, 2400),       # 10  Fmaj7 — galaxy
        (S[10], S[11] + 1, [43, 55, 59, 62, 67], 0.9, 1900),          # 11  G — a world
        (S[11], S[12] + 1, [45, 52, 60, 64, 69], 0.85, 1500),         # 12  Am — life
        (S[12], S[13] + .8, [46, 53, 57, 62, 65], 0.9, 1800),         # 13  Bbmaj7
        (S[13], w(14, 'imagine'), [41, 48, 57, 60, 64], 0.95, 2000),   # 14  Fmaj7
        (w(14, 'imagine'), S[14] + .6, [43, 50, 58, 62, 67], 1.0, 2400),  # 14  Gm9 lift
        (S[14], w(15, 'but'), [46, 53, 57, 62, 65, 69], 0.9, 1700),   # 15  Bbmaj9
        (w(15, 'but'), w(15, 'if'), [43, 55, 62, 65, 69], 0.85, 1500),  # 15  Gm11
        (w(15, 'if'), 88.6, [38, 50, 57, 64, 67, 69], 0.8, 1300),     # 15  Dsus — never resolved
    ]
    for t0, t1, ns, a, br, *rel in chords:
        pad(s, ns, t0, t1, 0.11 * a, att=1.8, rel=rel[0] if rel else 2.4, bright=br)
    # sparse piano-like motif that returns at turning points
    motif = [(S[3] + 1.0, [69, 72, 74]), (w(8, 'gas') - .1, [72, 74, 77]), (S[10] + .4, [74, 77, 81]), (S[14] + .5, [69, 74, 76])]
    for t0, ns in motif:
        for i, m in enumerate(ns):
            bell(s, t0 + i * 0.62, m, 0.035, dec=2.2, p=(i - 1) * .3, ratios=((1, 1), (2, .3), (3, .12), (4.01, .05)))
    # 05 arpeggio as particles lock in
    arp = [74, 77, 81, 84, 81, 77]
    for i, t0 in enumerate(np.arange(S[4] + .5, S[5] - .2, 0.19)):
        bell(s, t0, arp[i % 6], 0.012 + 0.006 * (i % 3 == 0), dec=0.55, p=np.sin(i * 1.3) * .6)
    # 11 orbital pulse
    for i, t0 in enumerate(np.arange(S[10] + .3, w(11, 'world'), 0.48)):
        bell(s, t0, [79, 74][i % 2], 0.011, dec=.7, p=np.sin(i) * .5)
    # 15 strings: slow-attack ensemble, no melodrama, out before the silence
    for t0, t1, ns in ((S[14] + .3, w(15, 'but') + .3, [58, 62, 65, 69]), (w(15, 'but'), w(15, 'if') + .3, [55, 62, 65, 70]), (w(15, 'if'), 88.7, [57, 62, 64, 69])):
        pad(s, ns, t0, t1, 0.06, att=1.6, rel=1.4, bright=2600, voices=4, width=.9)
    s *= envT([0, 89.0, 89.42, 90], [1, 1, 0, 0])
    return s


# ---------------------------------------------------------------- sound design
def build_sfx():
    x = np.zeros((2, N))
    # 01  the hook: a hit on frame one, a riser through the plunge with a pass-by for each world, a hard stop into
    #     near-silence on "nothing", then the burst and an open chord as the face forms
    imp, tand, tus = w(1, 'nothing') - .10, w(1, 'and'), w(1, 'us')
    boom(x, 0.0, 0.62, f0=74, f1=30, dec=1.1, air=0.5, airhi=2600)
    swell(x, 0.0, 0.9, 1500, 9000, 0.10, .05, 1.0)
    riser(x, 0.35, imp, 55, 660, 0.52, lo=140, hi=9000)
    zt = np.arange(0, imp, .002)
    zz = .16 + .42 * zt + 4.35 * np.clip((zt - .42) / (imp - .42), 0, 1) ** 1.35     # same zoom curve as scenes/s01.js
    for i in range(1, 6):
        t0 = zt[np.argmax(zz >= i)] - .12
        whoosh(x, t0 - .16, .42, 0.20 + .03 * i, 180 + 90 * i, 3000 + 900 * i, -.8 if i % 2 else .8, .8 if i % 2 else -.8)
        boom(x, t0, 0.16 + .03 * i, f0=90, f1=44, dec=.22, air=.35, airhi=3000)
    boom(x, imp, 0.55, f0=46, f1=20, dec=.35, air=.2)                                 # the door closing
    n = int((tand - imp) * SR); tt = np.arange(n) / SR
    place(x, pan(np.sin(2 * np.pi * 2960 * tt) * shape(n, [0, .1, .9, 1], [0, 1, .5, 0]) * .004, 0), imp)
    heartbeat(x, imp + .38, 0.20, f=46)
    riser(x, tand - .22, tand, 200, 900, 0.10, lo=600, hi=9000)
    boom(x, tand, 0.85, f0=84, f1=30, dec=1.5, air=.8, airhi=5000)
    crackle(x, tand, tus + .3, 420, 0.35, 2500, 12000)
    swell(x, tand, tus + .5, 2500, 12000, 0.07, .2)
    for i, m in enumerate((62, 69, 74, 78, 81)):
        glass(x, tus - .06 + i * .012, m, 0.045, dec=1.3, p=(i - 2) * .3)
    swell(x, tus - .2, S[1] - .15, 4500, 14000, 0.045, .45, 1.2)                       # stardust lifting off the face
    whoosh(x, S[1] - .42, .62, 0.22, 250, 8000, 0, 0)
    # 02  the limit of what we know: thin ticks travelling round the open circle, an inhale into the bang
    for i, t0 in enumerate(np.arange(S[1] + .8, w(2, 'trace') + .4, 0.11)):
        tick(x, t0, 0.03 * (0.5 + 0.5 * np.sin(i * .7) ** 2), 5200 + (i % 5) * 300, p=np.cos(i * .35) * .7)
    bell(x, w(2, 'earliest'), 93, 0.02, dec=1.2)
    riser(x, S[2] - 2.2, S[2] + 0.02, 60, 300, 0.10, lo=150, hi=7000)
    # 03  the bang: deep impact, an airy bloom, distant crackle as shells grow
    boom(x, S[2] + .02, 0.95, f0=70, f1=22, dec=2.8, air=0.7, airhi=2200)
    swell(x, S[2] + .05, S[3] + .5, 80, 3000, 0.14, .25, 1.2)
    crackle(x, S[2] + .3, S[3], 300, 0.35, 1500, 9000)
    whoosh(x, w(3, 'thirteen') - .2, 1.6, 0.06, 1500, 9000, -.7, .7)  # title light-sweep
    # 04  space stretching: long pitched-down groan and slow whooshes across the grid
    n = int((S[4] - S[3]) * SR); tt = np.arange(n) / SR
    groan = np.sin(2 * np.pi * np.cumsum(np.geomspace(110, 55, n)) / SR) * shape(n, [0, .3, 1], [0, 1, 0])
    place(x, pan(filt(groan, hi=400) * 0.08, 0), S[3])
    whoosh(x, w(4, 'stretched') - .3, 2.6, 0.07, 120, 1600, -.8, .8)
    whoosh(x, w(4, 'between') - .4, 2.2, 0.05, 200, 2400, .8, -.8)
    # 05  first particles: a rush of tiny clicks that slows and locks into a steady hum
    t0 = S[4]
    while t0 < S[5] - .3:
        rate = np.interp(t0, [S[4], S[4] + 1.5, S[5] - 1, S[5]], [40, 26, 7, 3])
        tick(x, t0, 0.04 + .02 * rng.random(), 2400 + 2600 * rng.random(), p=rng.random() * 1.6 - .8)
        t0 += 1 / rate * (0.6 + 0.8 * rng.random())
    for t0 in (w(5, 'particles') - .1, w(5, 'particles') + .25):
        bell(x, t0, 81, 0.03, dec=.8)
    # 06  plasma: dense muffled wash, crackle, a passing flash
    n = int((S[6] - S[5] + .5) * SR)
    wash = filt(noise(n), lo=60, hi=700) * shape(n, [0, .1, .85, 1], [0, 1, .9, 0])
    place(x, wash * 0.10, S[5])
    crackle(x, S[5] + .2, S[6], 160, 0.25, 400, 3000)
    whoosh(x, w(6, 'too') - .1, 0.9, 0.08, 800, 8000, -.9, .9)
    # 07  recombination: the fog lifts (wash opens and fades), a glassy release on "light", a receding wave
    swell(x, S[6], w(7, 'atoms') + .5, 100, 900, 0.07, .3)
    for i in range(6):
        bell(x, w(7, 'atoms') + i * .13, [88, 91, 86, 93, 89, 84][i], 0.012, dec=1.0, p=(i - 2.5) * .25)
    glass(x, w(7, 'light') - .05, 81, 0.05, dec=3.2); glass(x, w(7, 'light') - .02, 88, 0.025, dec=2.6, p=.3)
    swell(x, w(7, 'light') - .04, w(7, 'light') + 2.2, 900, 9000, 0.06, .08, 1.2)      # the bright front spreading
    whoosh(x, w(7, 'crossed'), 2.4, 0.06, 300, 5000, 0, 0)
    # 08  darkness — nothing but sub — then wind gathers, ignitions ring, a flare wipe
    swell(x, w(8, 'gravity') - .3, w(8, 'lit') + .1, 50, 320, 0.15, .9, 1.4)
    boom(x, w(8, 'lit') - .1, 0.35, f0=60, f1=38, dec=1.2, air=.3)
    for i, (dt, m) in enumerate(((-.06, 76), (.13, 79), (.24, 83), (.33, 81), (.40, 86), (.46, 84))):
        bell(x, w(8, 'lit') + dt, m, 0.045 if i == 0 else 0.025, dec=2.6, p=(i % 3 - 1) * .5)
    whoosh(x, S[8] - .45, .75, 0.09, 1200, 9000, -.6, .6)
    # 09  a star: churning rumble, pressure rising to its death, burst, debris shimmer
    n = int((w(9, 'died') + .3 - S[8]) * SR)
    rumble = filt(noise(n), lo=30, hi=180) * shape(n, [0, .15, 1], [0, .6, 1])
    place(x, rumble * 0.25, S[8])
    for i, el in enumerate(('new', 'elements', 'and')):
        bell(x, w(9, el) + .05, [69, 72, 76][i], 0.02, dec=1.2, p=(i - 1) * .4)
    riser(x, w(9, 'died') - 1.0, w(9, 'scattered') - .05, 40, 160, 0.10, lo=80, hi=3000)
    boom(x, w(9, 'scattered') - .05, 0.75, f0=80, f1=26, dec=2.0, air=.8, airhi=4000)
    crackle(x, w(9, 'scattered'), w(9, 'scattered') + 2.4, 220, 0.25, 2500, 11000)
    swell(x, w(9, 'scattered'), S[9] + .3, 3000, 12000, 0.04, .1)
    glass(x, w(9, 'us') - .1, 84, 0.025, dec=1.8)  # the ember
    # 10  galaxy: wide airy shimmer, slow whoosh on the pull back and push in
    swell(x, S[9], S[10] + .3, 4000, 14000, 0.035, .5)
    whoosh(x, S[9] + .2, 2.6, 0.05, 150, 1500, -.4, .4)
    whoosh(x, w(10, 'galaxies') - .2, 1.6, 0.05, 300, 3000, .5, -.5)
    # 11  a world: disk hiss, molten crackle, then the sea, and the dive into the storm
    swell(x, S[10], w(11, 'one', 1) + .4, 2500, 9000, 0.025, .4)
    crackle(x, w(11, 'one', 1) - .2, w(11, 'world') + .6, 120, 0.2, 300, 2500)
    n = int((S[11] - w(11, 'liquid') + .4) * SR)
    sea = filt(noise(n), lo=150, hi=1800) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.35 * np.arange(n) / SR)) * shape(n, [0, .3, 1], [0, 1, .6])
    place(x, sea * 0.07, w(11, 'liquid'))
    bell(x, w(11, 'water'), 79, 0.025, dec=1.5)
    whoosh(x, S[11] - 1.0, 1.3, 0.09, 200, 4000, 0, 0)
    # 12  life: muffled water and vent rumble; molecules tick together faster and faster until the ring closes on "life",
    #     two soft pops as the cell parts, then a note for each creature, placed where it appears
    swell(x, S[11], S[12] + .3, 40, 380, 0.13, .3, 1.0)
    chem, life, kept = w(12, 'chemistry'), w(12, 'life'), w(12, 'kept')
    for _ in range(26):
        bubble(x, S[11] + .2 + rng.random() * (S[12] - S[11] - .4), 0.022, rng.random() * 1.4 - .7)
    t0 = chem - .4
    while t0 < life - .02:
        k = (t0 - chem + .4) / (life - chem + .4)
        bell(x, t0, [81, 84, 86, 88, 91, 93][int(rng.random() * 3 + 3 * k)], 0.006 + .010 * k, dec=.35, p=rng.random() * 1.6 - .8)
        t0 += .13 - .09 * k
    for i, m in enumerate((57, 64, 69, 73)):
        glass(x, life - .06 + i * .01, m, 0.035, dec=1.4, p=(i - 1.5) * .3)
    heartbeat(x, life, 0.32)
    heartbeat(x, life + .62, 0.22)
    bubble(x, w(12, 'and') + .02, 0.10, -.35); bubble(x, w(12, 'and') + .09, 0.10, .35)
    whoosh(x, kept - .2, .9, 0.06, 400, 6000, 0, 0)
    for i, (m, p) in enumerate(((76, .1), (69, -.6), (72, -.35), (81, .7), (79, .55), (88, -.8))):
        bell(x, kept + .12 + i * .075, m, 0.026, dec=1.5, p=p)
    # 13  nervous systems: touch, the signal running home, the reply running out; a remembered pattern; then motion
    t = w(13, 'sensation')
    tick(x, t + .02, 0.13, 3000, .006, .4)
    for i in range(7):
        tick(x, t + .10 + i * .075, 0.03 + .006 * i, 3400 + 150 * i, .004, .35 - .13 * i)
    boom(x, t + .64, 0.10, f0=120, f1=70, dec=.16, air=.1)
    for i in range(8):
        tick(x, t + .72 + i * .065, 0.05 - .004 * i, 4400 - 120 * i, .004, -.5 + .14 * i)
    for i, t0 in enumerate(np.arange(w(13, 'memory') - .1, w(13, 'movement') - .2, 0.14)):
        bell(x, t0, [76, 79, 83, 79, 76, 83, 88][i % 7], 0.012, dec=.6, p=np.sin(i * 1.7) * .6)
    whoosh(x, w(13, 'movement') - .2, 1.4, 0.07, 250, 3500, -.7, .7)
    # 14  minds: each field sounds its own tone; three memory flashes; the plunge into the eye
    for i, word in enumerate(('fear', 'trust', 'grief', 'joy', 'imagine')):
        glass(x, w(14, word), [64, 69, 62, 74, 79][i], 0.04, dec=1.8, p=(i - 2) * .3)
    for dt in (-.10, .28, .64):                                                       # a hand, a tree, a world
        swell(x, w(14, 'imagine') + dt, w(14, 'imagine') + dt + .32, 1500, 10000, 0.05, .3)
    swell(x, w(14, 'why') - .1, S[14] - .1, 4500, 14000, 0.035, .45, 1.2)
    whoosh(x, w(14, 'why') - .4, 1.6, 0.09, 150, 5000, 0, 0)
    # 15  the next question: a soft shimmer as the outline is traced, the bush unfolding, then one pure tone
    whoosh(x, w(15, 'peak') - 1.15, .95, 0.055, 500, 7000, -.2, .1)                     # the face becomes the figure
    swell(x, w(15, 'peak') - .6, w(15, 'peak') + .5, 3000, 12000, 0.03, .6)
    for i, t0 in enumerate(np.arange(w(15, 'but') + .1, w(15, 'line') + .4, 0.09)):
        tick(x, t0, 0.015, 3200 + (i * 431) % 3000, .004, np.sin(i * 2.3) * .8)
    n = int((88.9 - w(15, 'what')) * SR); tt = np.arange(n) / SR
    tone = sum(a * np.sin(2 * np.pi * note(m) * tt) for m, a in ((81, 1), (88, .35), (93, .15)))
    place(x, tone * shape(n, [0, .25, .8, 1], [0, 1, .8, 0]) * 0.03, w(15, 'what'))
    x *= envT([0, 89.0, 89.42, 90], [1, 1, 0, 0])
    return x


def load_wav(p):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    y = np.frombuffer(raw, np.float32).astype(np.float64)
    out = np.zeros(N); out[: min(N, len(y))] = y[:N]
    return out


def write(path, st):
    data = np.clip(st.T, -1, 1).astype(np.float32).tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-c:a", "pcm_s24le", str(path)], input=data, check=True)


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def voice(src):
    """The narration, plus a 0-1 speech envelope for ducking (taken from the cue sheet when there is no narration)."""
    if src:
        vo = load_wav(src)
        k = int(0.18 * SR); c = np.cumsum(np.concatenate([np.zeros(k), np.abs(vo), np.zeros(k)])); e = (c[k:] - c[:-k])[: N] / k
        return vo, np.clip(e / 0.04, 0, 1)
    v = np.zeros(N)
    for ln in CUES["lines"]:
        v = np.maximum(v, np.clip((T - ln["t0"] + .12) / .12, 0, 1) * np.clip((ln["t1"] + .3 - T) / .3, 0, 1))
    return None, v


def build(which):
    global rng
    rng = np.random.default_rng({"score": 11, "sfx": 22}[which])
    imp, tand = w(1, 'nothing') - .10, w(1, 'and')
    if which == "score":
        s = build_score()
        return s * 0.75 + reverb(s, 5.5, 3000, seed=1) * 0.55 * envT([0, imp - .05, imp + .07, tand - .08, tand + .02, w(8, 'then') - .1, w(8, 'darkness') - .1, w(8, 'gravity'), w(8, 'gravity') + .8, 90], [1, 1, .12, .12, 1, 1, .15, .15, 1, 1])  # two true silences: 'nothing' and 'darkness'
    x = build_sfx()
    return x * 0.8 + reverb(x, 3.2, 4500, seed=2) * 0.4 * envT([0, imp, imp + .15, tand - .08, tand + .02, 90], [1, 1, .25, .2, 1, 1])


def finish(score, sfx, src):
    vo, v = voice(src)
    score_d, sfx_d = score * (1 - 0.67 * v), sfx * (1 - 0.42 * v)      # music steps back ~10 dB under speech, effects ~5 dB
    hook = envT([0, S[1], S[1] + .6, 90], [1.35, 1.35, 1, 1])           # the opening plays hotter
    score_d *= 0.34 / np.max(np.abs(score_d)); sfx_d *= 0.62 * hook / np.max(np.abs(sfx_d))
    mix = score_d + sfx_d
    if vo is not None:
        vo_st = np.stack([vo, vo]) * 0.92 + reverb(np.stack([vo, vo]), 1.6, 5000, seed=4) * 0.06
        mix = mix + vo_st * 0.80 / np.max(np.abs(vo_st))
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)                              # soft bus limiter
    mix *= 0.93 / np.max(np.abs(mix))
    mix[:, int(round(89.5 * SR)):] = 0.0                                 # last 12 frames: digital silence
    out = OUT / (f"mix_{Path(src).stem}.wav" if src else "mix_no_voice.wav")
    write(out, mix)
    print(out.name)


if __name__ == "__main__":
    # python3 audio/build_sound2.py [narration files...]   one finished mix per narration, or music and effects only
    from multiprocessing import Pool
    OUT.mkdir(parents=True, exist_ok=True)
    with Pool(2) as pool:
        score, sfx = pool.map(build, ["score", "sfx"])
    for src in sys.argv[1:] or [None]:
        finish(score, sfx, src)
