import math

import numpy as np
import pytest

from neurolens import ops
from neurolens.core import forward, neuron_directions


def test_erf_matches_math_erf():
    x = np.linspace(-5, 5, 1001)
    assert np.abs(ops.erf(x) - np.vectorize(math.erf)(x)).max() < 2e-7


def test_layernorm_normalises():
    x = np.random.default_rng(0).standard_normal((4, 32))
    y = ops.layernorm(x, np.ones(32), np.zeros(32), 1e-12)
    assert np.allclose(y.mean(-1), 0, atol=1e-6) and np.allclose(y.std(-1), 1, atol=1e-4)


@pytest.fixture(params=["text", "vision"])
def traced(request, text_model, vision_model, image):
    m, inp = (text_model, "the cat sat on a mat") if request.param == "text" else (vision_model, image)
    enc = m.encode(inp)
    return m, enc, forward(m.core, enc.x)


def test_shapes(traced):
    m, enc, tr = traced
    d, T = m.core.dims, len(enc.tokens)
    assert tr.resid.shape == (d["L"] + 1, T, d["D"])
    assert tr.resid_mid.shape == (d["L"], T, d["D"])
    assert tr.mlp.shape == (d["L"], T, d["F"])
    assert tr.attn.shape == (d["L"], d["H"], T, T)


def test_attention_rows_are_distributions(traced):
    _, _, tr = traced
    assert np.allclose(tr.attn.sum(-1), 1, atol=1e-5)


def test_residual_stream_adds_up(traced):
    """Each block only adds to the stream: the jumps match the recorded write sizes."""
    _, _, tr = traced
    np.testing.assert_allclose(np.linalg.norm(tr.resid_mid - tr.resid[:-1], axis=-1), tr.attn_out_norm, rtol=1e-4)
    np.testing.assert_allclose(np.linalg.norm(tr.resid[1:] - tr.resid_mid, axis=-1), tr.mlp_out_norm, rtol=1e-4)


def test_attention_follows_from_queries_and_keys(text_model):
    """The scores the page shows (q · k / √size) give the recorded shares."""
    tr = forward(text_model.core, text_model.encode("the cat sat on a mat").x)
    scores = tr.q[1, 0, -1] @ tr.k[1, 0].T / np.sqrt(tr.q.shape[-1])
    np.testing.assert_allclose(ops.softmax(scores), tr.attn[1, 0, -1], rtol=1e-4)


def test_text_is_causal(text_model):
    """Changing a later token must not change any earlier position."""
    a = forward(text_model.core, text_model.encode("the cat sat on a mat").x)
    b = forward(text_model.core, text_model.encode("the cat sat on a cat").x)
    np.testing.assert_allclose(a.mlp[:, :-1], b.mlp[:, :-1], rtol=1e-5)
    assert np.allclose(np.triu(a.attn, 1), 0)


def test_vision_tokens(vision_model, image):
    enc = vision_model.encode(image)
    assert enc.tokens[0] == "[CLS]" and len(enc.tokens) == 1 + enc.extra["grid"] ** 2
    assert enc.extra["image"].startswith("data:image/jpeg;base64,")


def test_neuron_directions_are_argmax(text_model):
    top = neuron_directions(text_model.core, k=3, chunk=7)
    b = text_model.core.blocks[1]
    logits = (b.w_out * text_model.core.out_g) @ text_model.core.out_w
    np.testing.assert_array_equal(top[1, :, 0], logits.argmax(-1))
