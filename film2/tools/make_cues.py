"""Write film2/cues.js and the .srt from the word start times of the Veda Sky narration (absolute seconds)."""
import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent.parent
CUTS = [0, 107, 239, 398, 531, 617, 736, 919, 1088, 1269, 1369, 1484, 1596, 1710, 1905]
RAW = """0.63 4.33 How@0.63 did@0.86 everything@1.17 come@1.80 from@2.03 nothing@2.35 and@3.28 become@3.44 us?@3.91
4.94 9.88 We@4.94 don't@5.09 know@5.33 what,@5.64 if@6.26 anything,@6.58 came@7.36 before@7.67 the@7.90 earliest@8.14 moment@8.68 we@8.99 can@9.15 trace.@9.31
10.85 16.56 Thirteen@10.85 point@11.24 eight@11.56 billion@11.87 years@12.41 ago,@12.65 the@13.20 universe@13.35 began@13.92 expanding@14.29 from@14.91 a@15.22 hot,@15.48 dense@15.69 state.@16.08
17.05 22.11 Space@17.05 itself@17.51 stretched@18.29 no@19.23 center,@19.46 just@20.17 more@20.56 room@20.79 between@21.22 everything.@21.49
22.46 25.69 As@22.46 it@22.61 cooled,@22.85 energy@23.55 formed@24.02 the@24.41 first@24.72 particles.@24.96
26.06 30.61 Hydrogen@26.06 and@26.68 helium@26.84 filled@27.46 a@27.70 cosmos@27.77 too@28.55 hot@28.87 for@29.18 light@29.34 to@29.57 travel@29.73 freely.@30.12
31.03 38.23 Three@31.03 hundred@31.34 eighty@31.73 thousand@32.20 years@32.67 later,@32.98 atoms@33.60 formed@33.99 and@34.77 light@35.01 crossed@35.40 the@35.79 darkness.@35.98 It@37.09 still@37.19 reaches@37.47 us.@37.82
39.06 45.27 Then@39.06 darkness.@39.76 Gravity@41.24 gathered@41.79 gas,@42.26 until@43.04 the@43.39 first@43.66 stars@43.90 lit@44.52 the@44.72 night.@44.83
45.85 52.76 Stars@45.85 forged@46.40 new@46.95 elements@47.61 and@48.16 when@48.23 they@48.35 died,@48.55 scattered@49.21 the@49.68 ingredients@50.07 for@50.46 worlds...@50.69 and@52.21 for@52.29 us.@52.41
53.49 57.05 Over@53.49 immense@53.69 time,@54.16 stars@55.05 gathered@55.41 into@55.95 galaxies.@56.19
57.43 61.72 Around@57.43 one@57.90 star,@58.13 one@59.07 small@59.38 world@59.96 had@60.24 liquid@60.47 water.@60.86
62.23 66.51 There,@62.23 chemistry@63.01 became@63.56 life@64.03 and@64.91 life@65.04 kept@65.67 changing.@65.90
66.95 71.13 Nervous@66.95 systems@67.50 brought@67.81 sensation...@68.12 memory...@69.45 movement.@70.54
71.67 79.28 Then@71.67 minds:@71.98 able@73.00 to@73.31 feel@73.46 fear,@73.86 trust,@74.56 grief,@75.34 joy@76.20 to@77.11 imagine...@77.21 and@78.30 ask@78.54 why.@78.85
79.86 88.60 We@79.86 may@80.01 feel@80.33 like@80.64 evolution's@80.95 peak.@81.81 But@82.51 evolution@82.75 has@83.53 no@83.84 finish@83.99 line.@84.31 If@85.24 everything@85.56 brought@86.06 us@86.37 here...@86.57 what's@87.63 next@87.97 now?@88.21"""
# caption chunks: (line, index of first word, text)
CAPS = [(1, 0, "How did everything come from nothing—"), (1, 6, "and become us?"), (2, 0, "We don't know what, if anything,"), (2, 6, "came before the earliest moment we can trace."),
 (3, 0, "13.8 billion years ago,"), (3, 6, "the universe began expanding from a hot, dense state."), (4, 0, "Space itself stretched—"), (4, 3, "no center, just more room between everything."),
 (5, 0, "As it cooled, energy formed the first particles."), (6, 0, "Hydrogen and helium filled a cosmos"), (6, 6, "too hot for light to travel freely."), (7, 0, "380,000 years later, atoms formed—"),
 (7, 8, "and light crossed the darkness."), (7, 13, "It still reaches us."), (8, 0, "Then darkness."), (8, 2, "Gravity gathered gas,"), (8, 5, "until the first stars lit the night."), (9, 0, "Stars forged new elements—"),
 (9, 4, "and when they died, scattered the ingredients for worlds..."), (9, 13, "and for us."), (10, 0, "Over immense time, stars gathered into galaxies."), (11, 0, "Around one star, one small world had liquid water."),
 (12, 0, "There, chemistry became life—"), (12, 4, "and life kept changing."), (13, 0, "Nervous systems brought sensation..."), (13, 4, "memory... movement."), (14, 0, "Then minds:"), (14, 2, "able to feel fear, trust, grief, joy—"),
 (14, 9, "to imagine... and ask why."), (15, 0, "We may feel like evolution's peak."), (15, 6, "But evolution has no finish line."), (15, 12, "If everything brought us here..."), (15, 17, "what's next now?")]
HIDE = {0, 1, 32}  # shown as large on-screen type instead
lines = []
for n, row in enumerate(RAW.splitlines(), 1):
    a, b, *ws = row.split()
    ws = [(w.rsplit("@", 1)[0], float(w.rsplit("@", 1)[1])) for w in ws]
    out = []
    for i, (w, t) in enumerate(ws):
        t1 = float(b) if i == len(ws) - 1 else min(ws[i + 1][1] - 0.06, t + 0.14 + 0.075 * len(re.sub(r"\W", "", w)))
        out.append({"w": w, "t0": t, "t1": round(t1, 3)})
    lines.append({"n": n, "t0": float(a), "t1": float(b), "words": out})
caps = [{"t0": round(lines[l - 1]["words"][i]["t0"] - 0.08, 3), "text": tx} for l, i, tx in CAPS]
for k, (l, i, _) in enumerate(CAPS):
    last = k + 1 == len(CAPS) or CAPS[k + 1][0] != l
    end = lines[l - 1]["t1"] + 0.35 if last else lines[l - 1]["words"][CAPS[k + 1][1] - 1]["t1"] + 0.3
    caps[k]["t1"] = round(min(end, caps[k + 1]["t0"] - 0.02) if k + 1 < len(caps) else end, 3)
    cut = next((c / 24 for c in CUTS if c / 24 > lines[l - 1]["t1"]), 90)
    caps[k]["t1"] = round(min(caps[k]["t1"], cut), 3)  # never carry a caption across a scene cut
    if k in HIDE:
        caps[k]["hide"] = True
(ROOT / "film2" / "cues.js").write_text("// generated by film2/tools/make_cues.py — do not edit by hand\nFILM.CUES = " + json.dumps({"fps": 24, "total": 2160, "scenes": [{"start": c} for c in CUTS], "lines": lines, "captions": caps}, indent=1, ensure_ascii=False) + ";\n")
f = lambda t: "%02d:%02d:%02d,%03d" % (t // 3600, t // 60 % 60, t % 60, round(t % 1 * 1000) % 1000)
(ROOT / "output").mkdir(exist_ok=True)
(ROOT / "output" / "From_Nothing_to_Us_captions.srt").write_text("\n".join(f"{k + 1}\n{f(c['t0'])} --> {f(c['t1'])}\n{c['text']}\n" for k, c in enumerate(caps)))
print(len(caps), "captions")
