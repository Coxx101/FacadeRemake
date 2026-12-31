"""Install optional local speech models from verified Sherpa-ONNX release archives."""
import argparse
import hashlib
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from pathlib import Path

BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models"
DEST = Path(__file__).resolve().parent / ".voices"
ARCHIVES = {
    "zh": {
        "vits-zh-aishell3": "c476bd76d7a25171014bdc1e3a38422f5af2045f43852d90dc4df67660482e20",
    },
    "en": {
        "vits-piper-en_US-ryan-high": "6a71edf4d308b9cb2eaeadc8d1f3c6bf96120ecb7fe52c29a2b6e139c59760ed",
        "vits-piper-en_US-lessac-high": "8619d204c7005866fe4f420181dfa79622af6a6222389f0b0818d2af31e0db0e",
    },
}


def install(name, checksum):
    target = DEST / name
    chinese = name == "vits-zh-aishell3"
    files = ["tokens.txt", "lexicon.txt", "vits-aishell3.onnx"] if chinese else [
        "tokens.txt", name.removeprefix("vits-piper-") + ".onnx", "espeak-ng-data/phondata",
    ]
    if all((target / item).is_file() for item in files):
        print("Already installed:", name)
        return
    with tempfile.TemporaryDirectory(dir=DEST) as directory:
        archive = Path(directory) / "model.tar.bz2"
        print("Downloading:", name, flush=True)
        with urllib.request.urlopen(f"{BASE}/{name}.tar.bz2", timeout=120) as response:
            with archive.open("wb") as out:
                shutil.copyfileobj(response, out)
        digest = hashlib.sha256()
        with archive.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        if digest.hexdigest() != checksum:
            raise ValueError(f"SHA-256 mismatch for {name}")
        with tarfile.open(archive, "r|bz2") as tar:
            for member in tar:
                parts = Path(member.name).parts
                if not member.isfile() or not parts or parts[0] != name or ".." in parts:
                    continue
                if chinese and member.name.split("/")[-1] not in files:
                    continue
                tar.extract(member, directory, filter="data")
        unpacked = Path(directory) / name
        if not all((unpacked / item).is_file() for item in files):
            raise ValueError(f"Incomplete archive for {name}")
        shutil.copytree(unpacked, target, dirs_exist_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--language", choices=["zh", "en", "both"], default="both")
    args = parser.parse_args()
    if not hasattr(tarfile, "data_filter"):
        parser.error("Please use an up-to-date Python version, preferably 3.12.")
    subprocess.run([sys.executable, "-m", "pip", "install", "sherpa-onnx==1.12.26", "numpy"], check=True)
    DEST.mkdir(exist_ok=True)
    for lang, models in ARCHIVES.items():
        if args.language in (lang, "both"):
            for model, sha256 in models.items():
                install(model, sha256)
