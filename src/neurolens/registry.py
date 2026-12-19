"""Supported checkpoints. Add a row to support another GPT-2 or ViT-style model."""

from dataclasses import dataclass
from functools import cache

from .models import Kind, Model, gpt2, vit


@dataclass(frozen=True)
class Spec:
    kind: Kind
    repo: str
    title: str


MODELS: dict[str, Spec] = {
    "gpt2": Spec("text", "openai-community/gpt2", "GPT-2 small"),
    "distilgpt2": Spec("text", "distilbert/distilgpt2", "DistilGPT-2"),
    "deit-tiny": Spec("vision", "facebook/deit-tiny-patch16-224", "DeiT-tiny"),
    "deit-small": Spec("vision", "facebook/deit-small-patch16-224", "DeiT-small"),
    "vit-base": Spec("vision", "google/vit-base-patch16-224", "ViT-B/16"),
}
_LOADERS = {"text": gpt2.load, "vision": vit.load}


def names(kind: Kind) -> list[str]:
    return [n for n, s in MODELS.items() if s.kind == kind]


@cache
def load(name: str, source: str | None = None) -> Model:
    """Load a registered model; ``source`` overrides the repo with a local directory."""
    spec = MODELS[name]
    return _LOADERS[spec.kind](name, spec.title, source or spec.repo)
