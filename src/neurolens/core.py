"""One pre-LayerNorm transformer forward pass for every model.

Each model loader converts its checkpoint into the canonical layout below
(all matrices multiply on the right: ``y = x @ W + b``), so text and vision
share exactly the same code path and the same captured activations.
"""

from dataclasses import dataclass

import numpy as np

from .ops import ACTIVATIONS, layernorm, softmax


@dataclass(frozen=True)
class Block:
    ln1_g: np.ndarray
    ln1_b: np.ndarray
    wq: np.ndarray  # (D, D)
    bq: np.ndarray
    wk: np.ndarray
    bk: np.ndarray
    wv: np.ndarray
    bv: np.ndarray
    wo: np.ndarray  # (D, D)
    bo: np.ndarray
    ln2_g: np.ndarray
    ln2_b: np.ndarray
    w_in: np.ndarray  # (D, F)
    b_in: np.ndarray
    w_out: np.ndarray  # (F, D)
    b_out: np.ndarray


@dataclass(frozen=True)
class Transformer:
    blocks: list[Block]
    n_heads: int
    eps: float
    activation: str  # key of ops.ACTIVATIONS
    causal: bool
    # Readout: final LayerNorm, then a projection onto output classes or the vocabulary.
    out_g: np.ndarray
    out_b: np.ndarray
    out_w: np.ndarray  # (D, V)
    out_bias: np.ndarray | None = None

    @property
    def dims(self) -> dict[str, int]:
        b = self.blocks[0]
        return {"L": len(self.blocks), "D": b.wq.shape[0], "F": b.w_in.shape[1], "H": self.n_heads}

    def readout(self, resid: np.ndarray) -> np.ndarray:
        logits = layernorm(resid, self.out_g, self.out_b, self.eps) @ self.out_w
        return logits if self.out_bias is None else logits + self.out_bias


@dataclass(frozen=True)
class Trace:
    """Everything the visualizer shows, at full precision."""

    resid: np.ndarray  # (L+1, T, D) residual stream before each block, plus the final one
    resid_mid: np.ndarray  # (L, T, D) after attention, before the MLP
    mlp: np.ndarray  # (L, T, F) MLP neuron activations (post-nonlinearity)
    q: np.ndarray  # (L, H, T, D/H) queries
    k: np.ndarray  # (L, H, T, D/H) keys
    v: np.ndarray  # (L, H, T, D/H) values
    attn: np.ndarray  # (L, H, T, T) attention patterns
    attn_out_norm: np.ndarray  # (L, T) size of what attention writes
    mlp_out_norm: np.ndarray  # (L, T) size of what the MLP writes


def forward(m: Transformer, x: np.ndarray) -> Trace:
    """Run the blocks on embeddings ``x`` of shape (T, D), keeping every intermediate."""
    T, D = x.shape
    H = m.n_heads
    dh = D // H
    act = ACTIVATIONS[m.activation]
    mask = np.triu(np.full((T, T), -np.inf, np.float32), 1) if m.causal else 0.0

    def heads(t: np.ndarray) -> np.ndarray:
        return t.reshape(T, H, dh).transpose(1, 0, 2)

    out = {k: [] for k in ("resid", "resid_mid", "mlp", "q", "k", "v", "attn", "attn_out_norm", "mlp_out_norm")}
    out["resid"].append(x)
    for b in m.blocks:
        h = layernorm(x, b.ln1_g, b.ln1_b, m.eps)
        q, k, v = heads(h @ b.wq + b.bq), heads(h @ b.wk + b.bk), heads(h @ b.wv + b.bv)
        att = softmax(q @ k.transpose(0, 2, 1) / np.sqrt(dh) + mask)
        attn_out = (att @ v).transpose(1, 0, 2).reshape(T, D) @ b.wo + b.bo
        x = x + attn_out
        out["resid_mid"].append(x)

        post = act(layernorm(x, b.ln2_g, b.ln2_b, m.eps) @ b.w_in + b.b_in)
        mlp_out = post @ b.w_out + b.b_out
        x = x + mlp_out
        out["resid"].append(x)

        out["mlp"].append(post)
        for name, t in (("q", q), ("k", k), ("v", v), ("attn", att)):
            out[name].append(t)
        out["attn_out_norm"].append(np.linalg.norm(attn_out, axis=-1))
        out["mlp_out_norm"].append(np.linalg.norm(mlp_out, axis=-1))
    return Trace(**{name: np.stack(t) for name, t in out.items()})


def neuron_directions(m: Transformer, k: int = 5, chunk: int = 512) -> np.ndarray:
    """For each MLP neuron, the k outputs its write direction promotes most: (L, F, k).

    Uses the final LayerNorm gain but ignores its normalisation (the usual
    "direct logit attribution" approximation).
    """
    L, F = m.dims["L"], m.dims["F"]
    top = np.zeros((L, F, k), np.int64)
    for li, b in enumerate(m.blocks):
        w = b.w_out * m.out_g
        for s in range(0, F, chunk):
            logits = w[s : s + chunk] @ m.out_w
            idx = np.argpartition(-logits, k, axis=-1)[:, :k]
            order = np.argsort(-np.take_along_axis(logits, idx, -1), -1)
            top[li, s : s + chunk] = np.take_along_axis(idx, order, -1)
    return top
