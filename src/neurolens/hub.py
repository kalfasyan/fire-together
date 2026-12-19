"""Locate checkpoint files: a local directory or a Hugging Face repo id."""

import json
import os
from pathlib import Path

import numpy as np

from . import torchfile

# Preferred first. Many older repos (e.g. facebook/deit-*) only have the PyTorch file.
WEIGHT_FILES = ("model.safetensors", "pytorch_model.bin")


def path(source: str, filename: str) -> Path:
    """Path to ``filename`` in a local directory or a Hub repo; FileNotFoundError if absent."""
    if Path(source).is_dir():
        p = Path(source) / filename
        if not p.is_file():
            raise FileNotFoundError(p)
        return p
    from huggingface_hub import hf_hub_download
    from huggingface_hub.errors import EntryNotFoundError

    try:
        return Path(hf_hub_download(source, filename))
    except EntryNotFoundError as e:
        raise FileNotFoundError(f"{source}/{filename}") from e


def config(source: str, filename: str = "config.json") -> dict:
    return json.loads(path(source, filename).read_text())


def weights(source: str, strip_prefix: str = "") -> dict[str, np.ndarray]:
    for filename in WEIGHT_FILES:
        try:
            p = path(source, filename)
        except FileNotFoundError:
            continue
        if filename.endswith(".safetensors"):
            from safetensors.numpy import load_file

            raw = load_file(p)
        else:
            raw = torchfile.load(p)
        return {k.removeprefix(strip_prefix): v.astype(np.float32) for k, v in raw.items()}
    raise FileNotFoundError(f"{source} has none of {', '.join(WEIGHT_FILES)}")


def cache_dir() -> Path:
    d = Path(os.environ.get("NEUROLENS_CACHE", Path.home() / ".cache" / "neurolens"))
    d.mkdir(parents=True, exist_ok=True)
    return d
