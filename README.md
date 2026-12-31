# From Nothing to Us

A 90-second film about the universe becoming us, drawn entirely by code: no images, footage or 3D models.
1920×1080 (or 1080×1920 for phones), 24 fps, 2160 frames.

## How it fits together

| Path | What it is |
|---|---|
| `film2/engine.js` | WebGL2 + Canvas2D engine: scene shaders, GPU particles (continuous motion blur, solid point clouds), bloom, grading, captions |
| `film2/scenes/s01.js` … `s15.js` | One file per scene; `s00_common.js` holds shared cameras and the portrait light and eye shaders |
| `film2/lib/human.js` | Head, hand and body sculpted as signed distance fields (preview with `film2/tools/preview_form.js`) |
| `film2/data/` | Point clouds baked from those forms (`film2/tools/bake_points.js head 300000`, `hand 60000`, `body 90000`) |
| `film2/cues.js` | Scene cuts, word timings and captions (from `film2/tools/make_cues.py`) |
| `audio/record_narration.py` | Records the narration as one take with the open-source Qwen3-TTS voice model |
| `audio/place_narration.py` | Lays that take on the 90 s timeline; scene cuts, cues and captions follow the voice |
| `narration/` | `take_raw.flac` (the untouched take) and `narration.mp3` (as used in the film) |
| `audio/build_sound2.py` | Synthesized score, sound effects and final mix, timed to the same cue sheet |
| `output/From_Nothing_to_Us_captions.srt` | Subtitles |

Every scene takes its timing from the narration's word times, so picture, captions and sound stay in step.

In the 9:16 cut, captions and titles stay inside the middle 800 px and above y 1500, clear of the buttons and
descriptions that Shorts, Reels and TikTok lay over a video.

## Build

Needs Node with Playwright (Chromium), Python 3 with NumPy, and ffmpeg.

```bash
film2/tools/build.sh                     # join the scene files (run after every scene edit)
cd film2 && node render.js --at "1@0,1@1.4,14@5.3" --scale 0.5 --out out   # stills: scene@seconds
cd film2 && node render.js --frames 0-2159 --out out                       # every frame
cd film2 && node render.js --v 1 --frames 0-2159 --out out_vertical         # the 9:16 cut, 1080x1920
python3 audio/build_sound2.py narration/narration.mp3                      # audio/v2/mix_narration.wav
ffmpeg -framerate 24 -i film2/out/f%04d.jpg -i audio/v2/mix_narration.wav -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 320k film.mp4
```

Give `build_sound2.py` any 90-second narration cut to the same cues; with none it writes music and effects only.
The narrator is an AI voice designed from a written description (Qwen3-TTS, Apache 2.0).
To change the narration: record, place, then run `film2/tools/make_cues.py` and re-render.

Typeface: Sora, SIL Open Font License (`film2/fonts/OFL.txt`).
