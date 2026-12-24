"""Fetch the public Kalam-base checkpoint or convert its local files to CT2 int8.

Run the download step with MotionStudio's Python. For conversion use a Python
with torch and transformers installed and pass --convert. See studio-workflows.md.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "Audio" / "Kalam-base"
TARGET = ROOT / "Audio" / "Kalam-base-ct2"
REVISION = "c27b3a15ec42a69c36fc435ac55893cef0d3e1a7"
WEIGHTS_SHA = "c1e326223ebcf24bdabc38bffaf8af2d64d85144e81a6425d7c9c4981e324b15"
FILES = (
    "README.md", "added_tokens.json", "config.json", "generation_config.json",
    "merges.txt", "model.safetensors", "normalizer.json", "preprocessor_config.json",
    "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json", "vocab.json",
)


def check_file(path, size):
    if path.stat().st_size != size:
        raise ValueError(f"Size mismatch for {path.name}")
    if path.name.startswith("model.safetensors"):
        with path.open("rb") as stream:
            digest = sha256()
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
            if digest.hexdigest() != WEIGHTS_SHA:
                raise ValueError("Unexpected model checksum")


def download():
    with urlopen(f"https://huggingface.co/api/models/kapturecx/Kalam-base/revision/{REVISION}?blobs=true", timeout=45) as response:
        info = json.load(response)
    if info["sha"] != REVISION:
        raise ValueError("Unexpected revision")
    sizes = {entry["rfilename"]: entry["size"] for entry in info["siblings"]}
    SOURCE.mkdir(exist_ok=True, parents=True)

    def fetch(name):
        dest = SOURCE / name
        if not dest.exists():
            part = dest.with_suffix(dest.suffix + ".partial")
            url = f"https://huggingface.co/kapturecx/Kalam-base/resolve/{REVISION}/{name}"
            with urlopen(url, timeout=120) as response, part.open("wb") as stream:
                shutil.copyfileobj(response, stream, 1024 * 1024)
            check_file(part, sizes[name])
            part.rename(dest)
        check_file(dest, sizes[name])
        print(name, sizes[name], flush=True)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(fetch, FILES))


def convert():
    if TARGET.exists():
        raise FileExistsError(f"Keep the existing conversion at {TARGET}")
    check_file(SOURCE / "model.safetensors", 290403936)
    # Use the installed torch/transformers runtime without installing packages
    # in it. CTranslate2 is a dependency of MotionStudio's faster-whisper.
    sys.path.append(str(ROOT / ".venv" / "Lib" / "site-packages"))
    from ctranslate2.converters import TransformersConverter

    converter = TransformersConverter(
        str(SOURCE), copy_files=["tokenizer.json", "preprocessor_config.json"]
    )
    converter.convert(str(TARGET), quantization="int8")
    shutil.copyfile(SOURCE / "README.md", TARGET / "README.md")
    (TARGET / "SOURCE.txt").write_text(
        f"Kapture CX, Kalam-base, CC BY-NC 4.0\nhttps://huggingface.co/kapturecx/Kalam-base/tree/{REVISION}\nConverted locally to CTranslate2 int8.\n",
        encoding="utf-8",
    )
    print(TARGET)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--convert", action="store_true")
    if parser.parse_args().convert:
        convert()
    else:
        download()
