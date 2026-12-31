"""Lay one continuous narration take onto the 90 s timeline and let it set the film's timing.

The speech itself is never cut, and the whole take shares one even pace. Only silence changes length: long pauses inside a line are tightened, the
pauses between lines are set to fill 90 s, and the scene cuts, word cues and captions then follow the voice. Writes narration/narration.mp3 and film2/tools/words.json; then run
film2/tools/make_cues.py. Needs numpy and faster-whisper (for word times).

  python3 audio/place_narration.py <take.wav> [--dry]
"""
import difflib, json, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SR, FPS, TOTAL = 48000, 24, 2160
LINES = """How did everything come from nothing, and become... us?
We don't know what, if anything, came before the earliest moment we can trace.
Thirteen point eight billion years ago, the universe began expanding from a hot, dense state.
Space itself stretched, no center, just more room between everything.
As it cooled, energy formed the first particles.
Hydrogen and helium filled a cosmos too hot for light to travel freely.
Three hundred eighty thousand years later, atoms formed and light crossed the darkness. It still reaches us.
Then, darkness. Gravity gathered gas, until the first stars lit the night.
Stars forged new elements, and when they died, scattered the ingredients for worlds... and for us.
Over immense time, stars gathered into galaxies.
Around one star, one small world had liquid water.
There, chemistry became life, and life kept changing.
Nervous systems brought sensation... memory... movement.
Then, minds: able to feel fear, trust, grief, joy, to imagine... and ask why.
We may feel like evolution's peak. But evolution has no finish line. If everything brought us here... what's next now?""".splitlines()
START, END = 0.55, 88.70                                   # first word, last word's end
GAP = [1.15, 2.1, 1.0, 0.9, 0.9, 1.1, 1.6, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.25]          # relative pause after each line
LEAD = [0, .44, .92, .42, .34, .34, .36, .72, .44, .50, .36, .38, .40, .38, .46]        # picture arrives this long before the voice


PACE = 1.06                                                # one even pace change for the whole take, never per phrase


def pcm(path, sr):
    return np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", f"atempo={PACE}", "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout, np.float32).copy()


def silences(x, sr, least=0.09):
    """Pauses as (start, end) seconds, from a 10 ms loudness curve."""
    h = sr // 100
    e = 20 * np.log10(np.sqrt(np.mean(x[: len(x) // h * h].reshape(-1, h) ** 2, axis=1)) + 1e-7)
    q = e < np.percentile(e, 90) - 32
    out, a = [], None
    for i, v in enumerate(np.append(q, False)):
        if v and a is None:
            a = i
        if not v and a is not None:
            if (i - a) / 100 >= least:
                out.append((a / 100, i / 100))
            a = None
    return out


def word_times(take):
    """Start and end of every script word: speech recognition, matched to the script, snapped to the real pauses."""
    from faster_whisper import WhisperModel
    seg, _ = WhisperModel("small.en", compute_type="int8", cpu_threads=4).transcribe(pcm(take, 16000), word_timestamps=True, condition_on_previous_text=False, beam_size=5)
    heard = [(re.sub(r"[^a-z0-9']", "", w.word.lower()), w.start, w.end) for s in seg for w in s.words]
    heard = [h for h in heard if h[0]]
    want = [re.sub(r"[^a-z0-9']", "", w.lower()) for ln in LINES for w in ln.split()]
    t0, t1 = [None] * len(want), [None] * len(want)
    for op, a, b, c, d in difflib.SequenceMatcher(None, want, [h[0] for h in heard], autojunk=False).get_opcodes():
        if op == "equal":
            for i, j in zip(range(a, b), range(c, d)):
                t0[i], t1[i] = heard[j][1], heard[j][2]
        elif op == "replace":                                                              # e.g. "13.8": share the span out
            s, e = heard[c][1], heard[d - 1][2]; n = np.cumsum([0] + [len(w) for w in want[a:b]]) / sum(len(w) for w in want[a:b])
            for i in range(a, b):
                t0[i], t1[i] = s + (e - s) * n[i - a], s + (e - s) * n[i - a + 1]
            print("  heard", [h[0] for h in heard[c:d]], "for", want[a:b])
        else:
            print("  note:", op, want[a:b], [h[0] for h in heard[c:d]])
    for i in range(len(want)):
        if t0[i] is None:
            t0[i] = t1[i - 1]; t1[i] = t0[i] + 0.12
    x = pcm(take, 16000); sil = silences(x, 16000)
    marks = [w[-1] in ".,:?" for ln in LINES for w in ln.split()]
    for i in range(len(want)):                                                             # a word can't start inside a pause
        t0[i] = next((b for a, b in sil if a - 0.04 <= t0[i] < b), t0[i])
    for i in range(1, len(want)):                                                          # after a comma or stop, sound resumes at the pause's end
        if marks[i - 1]:
            near = [(a, b) for a, b in sil if b - a >= 0.16 and t0[i - 1] + 0.08 < a and abs(b - t0[i]) < 1.0 and b < t0[i] + 0.9]
            if near:
                a, b = min(near, key=lambda s: abs(s[1] - t0[i])); t1[i - 1], t0[i] = a, b
                if t1[i] < b + 0.1:
                    t1[i] = b + 0.06 * len(want[i]) + 0.1
    for i in range(len(want) - 1):                                                         # keep starts in order
        if t0[i + 1] < t0[i] + 0.08:
            t0[i + 1] = t0[i] + 0.06 * len(want[i]) + 0.06
        t1[i] = max(min(t1[i], t0[i + 1]), t0[i] + 0.06)
    return t0, t1, sil, len(x) / 16000


def tighten(x, sr, sil, keep, least=0.30):
    """Shorten each pause to least + keep * (rest), removing only the middle of the silence. Returns audio and a time map."""
    n = int(0.012 * sr)                                               # crossfade at each join; it also shortens the audio
    parts, src, dst, pos, at = [], [0.0], [0.0], 0.0, 0.0
    for a, b in sil:
        cut = (b - a - least) * (1 - keep)
        if cut <= 0.02:
            continue
        m = a + (b - a - cut) * 0.45                                  # leave the natural decay and the breath before speech
        parts.append(x[int(pos * sr): int(m * sr)]); at += m - pos - n / sr; src += [m, m + cut]; dst += [at, at]; pos = m + cut
    parts.append(x[int(pos * sr):]); src.append(len(x) / sr); dst.append(at + len(x) / sr - pos)
    out = parts[0]
    for q in parts[1:]:                                               # tiny crossfades, silence on silence
        k = np.linspace(0, 1, n); out = np.concatenate([out[:-n], out[-n:] * (1 - k) + q[:n] * k, q[n:]])
    return out, lambda t: np.interp(t, src, dst)


def main(take, dry):
    t0, t1, sil, dur = word_times(take)
    raw, (r0, r1, rsil) = pcm(take, SR), (t0, t1, sil)
    idx, k = [], 0
    for ln in LINES:
        n = len(ln.split()); idx.append((k, k + n - 1)); k += n
    # tighten pauses inside lines only as much as it takes to leave a comfortable breath between lines
    for keep in np.arange(0.9, 0.09, -0.05):
        x, warp = tighten(raw, SR, rsil, keep)
        t0, t1 = [float(warp(t)) for t in r0], [float(warp(t)) for t in r1]
        sil = [(float(warp(a)), float(warp(b))) for a, b in rsil]
        lines = []                                                    # each line: from its first sound to the pause after its last
        for a, b in idx:
            head = [q for p, q in sil if abs(q - t0[a]) < 0.2]
            tail = [p for p, q in sil if p >= t1[b] - 0.25]
            lines.append((min(head, key=lambda q: abs(q - t0[a])) if head else t0[a], tail[0] if tail else len(x) / SR))
        speech = sum(b - a for a, b in lines); spare = END - START - speech
        gaps = 0.46 + (np.array(GAP) / sum(GAP)) * (spare - 0.46 * len(GAP))
        if gaps.mean() >= 0.64:
            break
    else:
        raise SystemExit(f"too long for 90 s: lines take {speech:.1f} s with every pause tightened")
    print(f"take {dur:.1f} s, lines {speech:.1f} s, pauses kept x{keep:.2f}, between lines {gaps.min():.2f}-{gaps.max():.2f} s")
    y = np.zeros(90 * SR, np.float32); at, out, starts = START, [], []
    # every voiced sound of the take must be inside a line (quiet breaths between lines are left out)
    e = 20 * np.log10(np.sqrt(np.mean(x[: len(x) // 480 * 480].reshape(-1, 480) ** 2, axis=1)) + 1e-7); loud = e > np.percentile(e, 90) - 18
    for a, b in lines:
        loud[max(0, int(a * 100) - 6): int(b * 100) + 12] = False
    if loud.sum() > 4:
        print("  WARNING: speech left out near", sorted({round(i / 100, 1) for i in np.where(loud)[0]}))
    level = [np.sqrt(np.mean(x[int(a * SR): int(b * SR)] ** 2)) for a, b in lines]; mid = np.median(level)
    for i, (a, b) in enumerate(lines):
        pre, post = 0.06, min(0.22, gaps[i] * 0.45 if i < len(gaps) else 0.22)
        s = x[max(0, int((a - pre) * SR)): int((b + post) * SR)].copy() * float(np.clip(mid / level[i], 0.79, 1.26))    # even loudness, within 2 dB
        f, g = int(0.04 * SR), int(post * 0.8 * SR); s[:f] *= np.linspace(0, 1, f); s[-g:] *= np.linspace(1, 0, g) ** 2
        p = int((at - pre) * SR); y[p: p + len(s)] += s[: len(y) - p]
        ws = LINES[i].split(); j = idx[i][0]
        out.append({"t0": round(at, 3), "t1": round(at + b - a, 3), "words": [{"w": w, "t0": round(at + t0[j + n] - a, 3), "t1": round(at + t1[j + n] - a, 3)} for n, w in enumerate(ws)]})
        starts.append(at); at += b - a + (gaps[i] if i < len(gaps) else 0)
    # a scene opens in the pause before its line, never on top of the previous sentence
    frames = [0] + [int(round(max(starts[i] - LEAD[i], out[i - 1]["t1"] + 0.10) * FPS)) for i in range(1, len(LINES))]
    print("scene lengths", [round((b - a) / FPS, 2) for a, b in zip(frames, frames[1:] + [TOTAL])])
    for ln in out:
        print(f"{ln['t0']:6.2f}", " ".join(f"{w['w']}@{w['t0']:.2f}" for w in ln["words"]))
    if dry:
        return
    (ROOT / "film2" / "tools" / "words.json").write_text(json.dumps({"cuts": frames, "lines": out}, indent=1))
    peak = np.max(np.abs(y)); y *= 0.89 / peak
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-i", "-", "-af", "highpass=f=65,equalizer=f=3400:t=q:w=1.2:g=1.2,acompressor=threshold=-20dB:ratio=2:attack=12:release=220:makeup=1.6,alimiter=limit=0.9", "-b:a", "256k", str(ROOT / "narration" / "narration.mp3")], input=y.tobytes(), check=True)


if __name__ == "__main__":
    main(sys.argv[1], "--dry" in sys.argv)
