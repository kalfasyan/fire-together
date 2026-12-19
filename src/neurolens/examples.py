"""The bundled examples shown by the hosted page."""

import logging
from pathlib import Path

from PIL import Image

from . import payload, registry
from .store import neurons_file, write_json

log = logging.getLogger(__name__)

TEXT = {
    "eiffel": ("Eiffel Tower", "The Eiffel Tower is located in the city of"),
    "ioi": ("Who gets the drink?", "When Mary and John went to the store, John gave a drink to"),
    "count": ("Counting", "one, two, three, four, five, six,"),
    "code": ("Python code", "for i in range(10):\n    print("),
}
IMAGES = {  # bundled with scikit-image
    "cat": ("Cat", "chelsea.png"),
    "coffee": ("Coffee cup", "coffee.png"),
    "rocket": ("Rocket", "rocket.jpg"),
}


def _image(filename: str) -> Image.Image:
    try:
        import skimage.data
    except ImportError as e:
        raise SystemExit("Example images need the 'examples' extra: uv sync --extra examples") from e
    return Image.open(Path(skimage.data.__file__).parent / filename)


def build(out: Path, text_model: str, vision_model: str) -> None:
    index = {"examples": [], "models": {}}
    jobs = [
        (text_model, {k: (label, lambda t=text: t) for k, (label, text) in TEXT.items()}),
        (vision_model, {k: (label, lambda f=fn: _image(f)) for k, (label, fn) in IMAGES.items()}),
    ]
    for name, items in jobs:
        model = registry.load(name)
        for key, (label, get_input) in items.items():
            d = payload.run(model, get_input(), label)
            file = write_json(out / f"{name}-{key}.json", d)
            best = d["vocab"][d["lens"]["ids"][-1][-1 if model.kind == "text" else 0][0]]
            log.info("%-22s → %r", label, best)
            index["examples"].append({"id": file.stem, "kind": model.kind, "label": label, "file": f"data/{file.name}"})
        index["models"][name] = {"neurons": f"data/{neurons_file(model, out).name}"}
    write_json(out / "index.json", index)
