"""Record the narration as one continuous take with Qwen3-TTS (open source, Apache 2.0, runs offline).

The narrator is an original voice described in words below; she reads the whole script in one go, so tone, pitch and
level stay the same throughout. About 9x real time on 4 CPU cores. Then run audio/place_narration.py on the result.

  python3 audio/record_narration.py <model folder> <take.wav> [seed]        (pip install qwen-tts)
Model: Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign. The film uses seed 2.
"""
import sys
import numpy as np, soundfile as sf, torch
from qwen_tts import Qwen3TTSModel

VOICE = ("A warm American woman in her early thirties narrating a premium science documentary. Calm, clear and intimate, with a smooth, rounded mid-low voice. "
         "Unhurried, steady pace and the same even tone and volume from the first word to the last. Quiet wonder, natural breaths, precise diction, close studio microphone, no background noise. Never theatrical, never sing-song.")
SCRIPT = """How did everything come from nothing... and become us?
We don't know what, if anything, came before the earliest moment we can trace.
Thirteen point eight billion years ago, the universe began expanding from a hot, dense state.
Space itself stretched. No center, just more room between everything.
As it cooled, energy formed the first particles.
Hydrogen and helium filled a cosmos too hot for light to travel freely.
Three hundred eighty thousand years later, atoms formed, and light crossed the darkness. It still reaches us.
Then, darkness. Gravity gathered gas, until the first stars lit the night.
Stars forged new elements, and when they died, scattered the ingredients for worlds... and for us.
Over immense time, stars gathered into galaxies.
Around one star, one small world had liquid water.
There, chemistry became life, and life kept changing.
Nervous systems brought sensation... memory... movement.
Then, minds. Able to feel fear, trust, grief, joy. To imagine... and ask why.
We may feel like evolution's peak. But evolution has no finish line. If everything brought us here... what's next now?"""

if __name__ == "__main__":
    folder, out, seed = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2
    model = Qwen3TTSModel.from_pretrained(folder, device_map="cpu", dtype=torch.bfloat16)
    torch.manual_seed(seed); np.random.seed(seed)
    wav, sr = model.generate_voice_design(text=SCRIPT, language="English", instruct=VOICE, max_new_tokens=2048, do_sample=True, temperature=0.75, top_p=0.9, top_k=40, repetition_penalty=1.05)
    sf.write(out, wav[0], sr)
