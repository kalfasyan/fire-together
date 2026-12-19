"""Run a model on one input and pack the trace into compact JSON for the browser.

Activations are float16; attention is uint8 probabilities.
Long inputs (image patches) keep the head-mean pattern plus each head's
first-token ([CLS]) row instead of every head's full T×T matrix, and no queries, keys or values.
"""

import base64
from typing import Any

import numpy as np

from .core import forward, neuron_directions
from .models import Model
from .ops import softmax

LENS_K = 5
FULL_ATTENTION_MAX_T = 64


def _b64(a: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def half(a: np.ndarray) -> str:
    """Little-endian float16: ~0.05% relative error at any magnitude.

    Fixed-point won't do: GPT-2's residual stream has a few dimensions near 3000 among
    values around 1, so one scale per layer would round almost everything to zero.
    """
    return _b64(a.astype("<f2"))


def unit8(a: np.ndarray) -> str:
    return _b64(np.clip(np.round(a * 255), 0, 255).astype(np.uint8))


def _r(a: np.ndarray) -> list:
    return np.round(a.astype(np.float64), 3).tolist()


def run(model: Model, inp: Any, label: str = "") -> dict[str, Any]:
    enc = model.encode(inp)
    tr = forward(model.core, enc.x)
    T = enc.x.shape[0]

    probs = softmax(model.core.readout(tr.resid))  # (L+1, T, V): the logit lens
    top = np.argsort(-probs, -1)[..., :LENS_K]
    if T > FULL_ATTENTION_MAX_T:
        attention = {"attn_mean": unit8(tr.attn.mean(1)), "attn_row0": unit8(tr.attn[:, :, 0, :])}
    else:
        attention = {"attn": unit8(tr.attn), "q": half(tr.q), "k": half(tr.k), "v": half(tr.v)}

    return {
        "model": model.name,
        "title": model.title,
        "kind": model.kind,
        "input": label,
        "tokens": enc.tokens,
        "dims": {**model.core.dims, "T": T, "V": model.core.out_w.shape[1]},
        "content": half(enc.content),
        "resid": half(tr.resid),
        "resid_mid": half(tr.resid_mid),
        "mlp": half(tr.mlp),
        **attention,
        "norms": {
            "resid": _r(np.linalg.norm(tr.resid, axis=-1)),
            "attn_out": _r(tr.attn_out_norm),
            "mlp_out": _r(tr.mlp_out_norm),
        },
        "mlp_mean_abs": _r(np.abs(tr.mlp).mean(-1)),
        "lens": {"ids": top.tolist(), "p": _r(np.take_along_axis(probs, top, -1))},
        "vocab": {int(i): model.label(i) for i in np.unique(top)},
        **enc.extra,
    }


def neurons(model: Model, k: int = LENS_K) -> dict[str, Any]:
    """Per-neuron dictionary: which outputs each MLP neuron pushes toward."""
    top = neuron_directions(model.core, k)
    assert top.max() < 2**16, "output ids must fit in uint16"
    return {
        "model": model.name,
        "k": k,
        "top": _b64(top.astype(np.uint16)),
        "vocab": {int(i): model.label(i) for i in np.unique(top)},
    }
