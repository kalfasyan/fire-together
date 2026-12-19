"""Elementwise building blocks shared by every model."""

import numpy as np


def layernorm(x: np.ndarray, g: np.ndarray, b: np.ndarray, eps: float) -> np.ndarray:
    mu = x.mean(-1, keepdims=True)
    var = ((x - mu) ** 2).mean(-1, keepdims=True)
    return (x - mu) / np.sqrt(var + eps) * g + b


def softmax(x: np.ndarray, axis: int = -1) -> np.ndarray:
    e = np.exp(x - x.max(axis, keepdims=True))
    return e / e.sum(axis, keepdims=True)


def gelu_tanh(x: np.ndarray) -> np.ndarray:
    """GPT-2's "gelu_new"."""
    return 0.5 * x * (1 + np.tanh(0.7978845608028654 * (x + 0.044715 * x**3)))


def erf(x: np.ndarray) -> np.ndarray:
    """Abramowitz & Stegun 7.1.26 (max error 1.5e-7), so we need no SciPy."""
    s, a = np.sign(x), np.abs(x)
    t = 1 / (1 + 0.3275911 * a)
    poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
    return s * (1 - poly * np.exp(-(a**2)))


def gelu_erf(x: np.ndarray) -> np.ndarray:
    """Exact GELU, as used by ViT."""
    return 0.5 * x * (1 + erf(x / np.sqrt(2.0)))


ACTIVATIONS = {"gelu_new": gelu_tanh, "gelu": gelu_erf}
