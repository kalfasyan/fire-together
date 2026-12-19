"""Write payloads to a data directory that the web page reads.

Layout (all relative to the directory, which is served at ``data/``)::

    index.json                {"examples": [...], "models": {name: {"neurons": url}}}
    <model>-<key>.json        one precomputed example
    neurons-<model>.json      per-neuron dictionary
"""

import json
from pathlib import Path
from typing import Any

from . import payload
from .models import Model


def write_json(path: Path, obj: Any) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":")))
    tmp.replace(path)  # atomic: readers never see a half-written file
    return path


def neurons_file(model: Model, directory: Path) -> Path:
    """Build the neuron dictionary once and reuse it."""
    path = directory / f"neurons-{model.name}.json"
    return path if path.exists() else write_json(path, payload.neurons(model))


def read_index(directory: Path) -> dict[str, Any]:
    path = directory / "index.json"
    return json.loads(path.read_text()) if path.exists() else {"examples": [], "models": {}}
