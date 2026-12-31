"""Narrate the film with Kokoro-82M (open source, runs offline) and fit it to the cue sheet in film2/cues.js.

Each line is spoken whole, so the melody of the sentence is kept. The model reports how long every sound lasts, so each
phrase is then nudged (pitch untouched) to start on its cue and to fill the time the picture gives it.

  python3 audio/make_narration.py <voice> <out.wav> [lines, e.g. 1,2,14,15] --models <folder>

The folder holds model.onnx (onnx-community/Kokoro-82M-v1.0-ONNX-timestamped) and voices-v1.0.bin (kokoro-onnx release).
Needs: pip install kokoro-onnx numpy.
"""
import argparse, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
SR, OUT_SR, HOP = 24000, 48000, 600
CUES = json.loads(re.search(r"FILM\.CUES = (\{.*\});?\s*$", (ROOT / "film2" / "cues.js").read_text(), re.S).group(1))["lines"]
# what is spoken, and the index of the word that opens each phrase
SCRIPT = {
    1: ("How did everything come from... nothing? And become... us?", [0, 5, 6, 8]),
    2: ("We don't know what, if anything, came before the earliest moment we can trace.", [0, 4, 6]),
    3: ("Thirteen point eight billion years ago, the universe began expanding from a hot, dense state.", [0, 6, 12]),
    4: ("Space itself stretched. No center, just more room between everything.", [0, 3, 5]),
    5: ("As it cooled, energy formed the first particles.", [0, 3]),
    6: ("Hydrogen and helium filled a cosmos, too hot for light to travel freely.", [0, 6]),
    7: ("Three hundred eighty thousand years later, atoms formed, and light crossed the darkness. It still reaches us.", [0, 6, 8, 13]),
    8: ("Then, darkness. Gravity gathered gas, until the first stars lit the night.", [0, 2, 5]),
    9: ("Stars forged new elements, and when they died, scattered the ingredients for worlds... and for us.", [0, 4, 8, 13]),
    10: ("Over immense time, stars gathered into galaxies.", [0, 3]),
    11: ("Around one star, one small world had liquid water.", [0, 3]),
    12: ("There, chemistry became life, and life kept changing.", [0, 1, 4]),
    13: ("Nervous systems brought sensation... memory... movement.", [0, 4, 5]),
    14: ("Then, minds: able to feel fear, trust, grief, joy, to imagine... and ask why.", [0, 2, 5, 6, 7, 8, 9, 11]),
    15: ("We may feel like evolution's peak. But evolution has no finish line. If everything brought us here... what's next now?", [0, 6, 12, 17]),
}


def ff(x, af, sr_in=SR, sr_out=SR):
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ac", "1", "-ar", str(sr_in), "-i", "-", "-af", af, "-f", "f32le", "-ac", "1", "-ar", str(sr_out), "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def speak(k, voice, text, speed):
    """Audio plus the start and end time of every word."""
    tk = k.tokenizer
    ph = tk.known(tk.phonemize(text, "en-gb" if voice[0] == "b" else "en-us"))
    ids = tk.tokenize(ph)
    style = np.asarray(k.get_voice_style(voice)[len(ids)], np.float32).reshape(1, -1)
    wav, dur = k.sess.run(None, {"input_ids": np.array([[0, *ids, 0]], np.int64), "style": style, "speed": np.array([speed], np.float32)})
    wav, dur = wav[0], np.asarray(dur[0], float)
    edge = np.concatenate([[0], np.cumsum(dur)]) * (len(wav) / dur.sum()) / SR
    words, cur = [], None
    for i, ch in enumerate(ph):
        a, b = edge[i + 1], edge[i + 2]
        if ch == " ":
            cur = None
        elif ch.isalpha() or ch in "ˈˌː":
            if cur is None:
                cur = [a, b]; words.append(cur)
            cur[1] = b
    return wav, words


def fit(k, voice, n):
    text, starts = SCRIPT[n]
    cue = CUES[n - 1]["words"]
    count = len(cue)
    wav, w = speak(k, voice, text, 1.0)
    if len(w) != count:
        raise SystemExit(f"line {n}: {len(w)} spoken words for {count} cues")
    seg = [(s, (starts + [count])[i + 1] - 1) for i, s in enumerate(starts)]
    ratio = sum(w[b][1] - w[a][0] for a, b in seg) / sum(cue[b]["t1"] - cue[a]["t0"] for a, b in seg)
    if abs(ratio - 1) > 0.04:                                       # ask the model itself for the right pace first
        wav, w = speak(k, voice, text, float(np.clip(ratio, 0.72, 1.3)))
    out = []
    for i, (a, b) in enumerate(seg):
        t0, room = cue[a]["t0"], (cue[seg[i + 1][0]]["t0"] if i + 1 < len(seg) else cue[b]["t1"] + 0.25) - cue[a]["t0"]
        s0, s1 = w[a][0] - 0.035, w[b][1] + 0.09
        if i + 1 < len(seg):
            s1 = min(s1, w[seg[i + 1][0]][0] - 0.02)
        x = wav[max(0, int(s0 * SR)): int(s1 * SR)].copy()
        want = min(cue[b]["t1"] - t0 + 0.12, room - 0.02)
        tempo = float(np.clip(len(x) / SR / want, 0.86, 1.16))
        if len(x) / SR / tempo > room:
            tempo = len(x) / SR / room
        if abs(tempo - 1) > 0.015:
            x = ff(x, f"rubberband=tempo={tempo:.4f}:pitchq=quality:formant=preserved")
        f0, f1 = int(.012 * SR), min(len(x) // 3, int(.05 * SR))
        x[:f0] *= np.linspace(0, 1, f0); x[-f1:] *= np.linspace(1, 0, f1) ** 1.5
        out.append((t0 - 0.03, x, tempo))
    return n, out


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("voice"); ap.add_argument("out"); ap.add_argument("lines", nargs="?"); ap.add_argument("--models", required=True)
    a = ap.parse_args()
    k = Kokoro(str(Path(a.models) / "model.onnx"), str(Path(a.models) / "voices-v1.0.bin"))
    todo = [int(x) for x in a.lines.split(",")] if a.lines else sorted(SCRIPT)
    track = np.zeros(int(90 * SR), np.float32)
    with ThreadPoolExecutor(2) as pool:
        for n, parts in pool.map(lambda n: fit(k, a.voice, n), todo):
            for t0, x, _ in parts:
                i = max(0, int(t0 * SR)); track[i: i + len(x)] += x[: len(track) - i]
            print(f"line {n:2d} tempo", " ".join(f"{t:.2f}" for *_, t in parts), flush=True)
    # broadcast-style polish: rumble out, a little warmth and air, gentle levelling
    y = ff(track, "highpass=f=70,equalizer=f=190:t=q:w=1:g=1.5,equalizer=f=3600:t=q:w=1.2:g=2,highshelf=f=8500:g=2.5,acompressor=threshold=-22dB:ratio=2.6:attack=8:release=160:makeup=2,deesser=i=0.35", SR, OUT_SR)
    y = np.pad(y, (0, max(0, 90 * OUT_SR - len(y))))[: 90 * OUT_SR]; y *= 0.89 / np.max(np.abs(y))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(OUT_SR), "-i", "-", "-c:a", "pcm_s24le", a.out], input=y.astype(np.float32).tobytes(), check=True)
