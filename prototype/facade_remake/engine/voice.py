"""Optional local bilingual TTS. Only generated lines go through this adapter."""
import io
import re
import wave
from functools import lru_cache
from pathlib import Path
from threading import Lock

MODEL = Path(__file__).resolve().parents[2] / ".voices" / "vits-zh-aishell3"
SPEED = {"happy": 1.17, "angry": 1.22, "sad": .96, "thinking": 1.01, "embarrassed": 1.04}
_lock = Lock()


def available(english):
    if english:
        return all((MODEL.parent / f"vits-piper-en_US-{name}-high").is_dir()
                   for name in ("ryan", "lessac"))
    return MODEL.is_dir()


@lru_cache(maxsize=3)
def engine(speaker):
    import sherpa_onnx as so
    if speaker:
        name = "en_US-ryan-high" if speaker == "trip" else "en_US-lessac-high"
        folder = MODEL.parent / ("vits-piper-" + name)
        vits = so.OfflineTtsVitsModelConfig(
            model=str(folder / (name + ".onnx")), tokens=str(folder / "tokens.txt"),
            data_dir=str(folder / "espeak-ng-data"))
    else:
        vits = so.OfflineTtsVitsModelConfig(
            model=str(MODEL / "vits-aishell3.onnx"),
            lexicon=str(MODEL / "lexicon.txt"),
            tokens=str(MODEL / "tokens.txt"),
        )
    model = so.OfflineTtsModelConfig(vits=vits, num_threads=3)
    return so.OfflineTts(so.OfflineTtsConfig(model=model))


def synthesize(line, english=False):
    import numpy as np
    text = line.text
    if not english:
        for name, spoken in [("Trip", "特里普"), ("Grace", "格蕾丝"), ("Vince", "文斯")]:
            text = re.sub(name, spoken, text, flags=re.I)
        if not re.search(r"[一-龥]", text):
            return None
    with _lock:
        sid = 0 if english else (10 if line.speaker == "trip" else 9)
        audio = engine(line.speaker if english else None).generate(
            text, sid=sid, speed=SPEED.get(line.face, 1.1))
    samples = np.asarray(audio.samples)
    if not samples.size:
        return None
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(audio.sample_rate)
        wav.writeframes((samples * (28000 / max(.01, np.abs(samples).max()))).astype("<i2").tobytes())
    return buf.getvalue(), len(samples) / audio.sample_rate
