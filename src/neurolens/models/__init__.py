"""Model adapters: turn a checkpoint into a canonical Transformer plus an input encoder."""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Literal

import numpy as np

from ..core import Transformer

Kind = Literal["text", "vision"]


@dataclass(frozen=True)
class Encoded:
    x: np.ndarray  # (T, D) input embeddings: content + position
    content: np.ndarray  # (T, D) the same before positions are added
    tokens: list[str]  # one display label per position
    extra: dict[str, Any] = field(default_factory=dict)  # kind-specific payload fields


@dataclass(frozen=True)
class Model:
    name: str
    title: str
    kind: Kind
    core: Transformer
    encode: Callable[[Any], Encoded]
    label: Callable[[int], str]  # output id -> readable label
