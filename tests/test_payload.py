import base64
import json

import numpy as np

from neurolens import payload


def _decode(b64: str) -> np.ndarray:
    return np.frombuffer(base64.b64decode(b64), "<f2")


def test_small_values_survive_next_to_massive_ones():
    """GPT-2 has residual dimensions near 3000; the ordinary ones must not be rounded away."""
    a = np.random.default_rng(0).standard_normal((3, 5, 7)).astype(np.float32)
    a[:, :, 0] = 3000
    np.testing.assert_allclose(_decode(payload.half(a)).reshape(a.shape), a, rtol=1e-3, atol=1e-6)


def test_text_payload(text_model):
    d = json.loads(json.dumps(payload.run(text_model, "the cat sat")))  # JSON-safe
    L, D, F, H, T = (d["dims"][k] for k in "LDFHT")
    assert d["tokens"] == ["the", "cat", "sat"]
    assert _decode(d["mlp"]).size == L * T * F
    assert len(base64.b64decode(d["attn"])) == L * H * T * T
    assert np.array(d["lens"]["ids"]).shape == (L + 1, T, payload.LENS_K)
    assert all(str(i) in d["vocab"] for i in np.unique(d["lens"]["ids"]))


def test_long_inputs_keep_compact_attention(vision_model, image, monkeypatch):
    monkeypatch.setattr(payload, "FULL_ATTENTION_MAX_T", 2)
    d = payload.run(vision_model, image)
    L, H, T = (d["dims"][k] for k in "LHT")
    assert "attn" not in d
    assert len(base64.b64decode(d["attn_mean"])) == L * T * T
    assert len(base64.b64decode(d["attn_row0"])) == L * H * T
    assert d["grid"] == 2


def test_neuron_dictionary(text_model):
    d = payload.neurons(text_model, k=3)
    top = np.frombuffer(base64.b64decode(d["top"]), np.uint16)
    dims = text_model.core.dims
    assert top.size == dims["L"] * dims["F"] * 3
    assert set(top.tolist()) <= set(d["vocab"])


def test_input_lesson_fields(text_model, vision_model, image):
    """What the page needs to show how the input becomes vectors."""
    d = payload.run(text_model, "the cat")
    assert d["ids"] == [1, 2] and d["dims"]["V"] == 12
    assert _decode(d["content"]).size == _decode(d["resid"]).size // (d["dims"]["L"] + 1)
    d = payload.run(vision_model, image)
    filters = np.frombuffer(base64.b64decode(d["filters"]), np.uint8)
    assert filters.size == d["dims"]["D"] * d["patch"] ** 2 * 3


def test_patch_content_is_filter_scores(vision_model, image):
    """Content + position is the model input, and [CLS] content doesn't depend on the image."""
    from PIL import ImageOps

    a, b = vision_model.encode(image), vision_model.encode(ImageOps.invert(image))
    np.testing.assert_allclose(a.x - a.content, b.x - b.content, atol=1e-5)
    np.testing.assert_array_equal(a.content[0], b.content[0])
    assert not np.allclose(a.content[1:], b.content[1:])
