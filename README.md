# From Nothing to Us

A 90-second film about the universe becoming us, drawn entirely by code: no images, footage or 3D models.
1920×1080, 24 fps, 2160 frames.

## How it fits together

| Path | What it is |
|---|---|
| `film2/engine.js` | WebGL2 + Canvas2D engine: scene shaders, GPU particles with motion blur, bloom, grading, captions |
| `film2/scenes/s01.js` … `s15.js` | One file per scene; `s00_common.js` holds shared cameras and the head and eye shaders |
| `film2/lib/human.js` | Head, hand and body sculpted as signed distance fields |
| `film2/data/` | Point clouds baked from those forms (`film2/tools/bake_points.js`) |
| `film2/cues.js` | Scene cuts, word timings and captions (from `film2/tools/make_cues.py`) |
| `audio/build_sound2.py` | Synthesized score, sound effects and final mix, timed to the same cue sheet |
| `output/From_Nothing_to_Us_captions.srt` | Subtitles |

Every scene takes its timing from the narration's word times, so picture, captions and sound stay in step.

## Build

Needs Node with Playwright (Chromium), Python 3 with NumPy, and ffmpeg.

```bash
film2/tools/build.sh                     # join the scene files (run after every scene edit)
cd film2 && node render.js --at "1@0,1@1.4,14@5.3" --scale 0.5 --out out   # stills: scene@seconds
cd film2 && node render.js --frames 0-2159 --out out                       # every frame
python3 audio/build_sound2.py            # audio/v2/mix.wav
ffmpeg -framerate 24 -i film2/out/f%04d.jpg -i audio/v2/mix.wav -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 320k film.mp4
```

The mix looks for the narration at `narration/veda/narration_final.wav` or
`narration/veda/Narration_Veda_Sky_timed_90s.mp3`. Without it, it writes `mix_no_voice.wav` (music and effects only).

Typeface: Sora, SIL Open Font License (`film2/fonts/OFL.txt`).
