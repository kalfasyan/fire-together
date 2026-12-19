"""Tiny random checkpoints in the real Hugging Face file formats, so tests run offline in milliseconds."""

import json

import numpy as np
import pytest
from safetensors.numpy import save_file

from neurolens.models import gpt2, vit

L, D, H, F = 2, 16, 2, 32
WORDS = ["the", "cat", "sat", "on", "a", "mat", "and", "then", "it", "ran", "away"]


def _ln(prefix: str) -> dict[str, np.ndarray]:
    rng = np.random.default_rng(len(prefix))
    return {prefix + ".weight": 1 + 0.1 * rng.standard_normal(D).astype(np.float32),
            prefix + ".bias": 0.1 * rng.standard_normal(D).astype(np.float32)}  # fmt: skip


@pytest.fixture(scope="session")
def rng():
    return np.random.default_rng(0)


@pytest.fixture(scope="session")
def gpt2_dir(tmp_path_factory, rng):
    d = tmp_path_factory.mktemp("gpt2")
    n = lambda *s: (0.2 * rng.standard_normal(s)).astype(np.float32)  # noqa: E731
    vocab = {w: i for i, w in enumerate(["[UNK]", *WORDS])}
    w = {
        "transformer.wte.weight": n(len(vocab), D),
        "transformer.wpe.weight": n(16, D),
        **_ln("transformer.ln_f"),
    }
    for i in range(L):
        p = f"transformer.h.{i}."
        w |= _ln(p + "ln_1") | _ln(p + "ln_2")
        w |= {p + "attn.c_attn.weight": n(D, 3 * D), p + "attn.c_attn.bias": n(3 * D),
              p + "attn.c_proj.weight": n(D, D), p + "attn.c_proj.bias": n(D),
              p + "mlp.c_fc.weight": n(D, F), p + "mlp.c_fc.bias": n(F),
              p + "mlp.c_proj.weight": n(F, D), p + "mlp.c_proj.bias": n(D)}  # fmt: skip
    save_file(w, d / "model.safetensors")
    (d / "config.json").write_text(json.dumps({"n_layer": L, "n_embd": D, "n_head": H}))
    from tokenizers import Tokenizer, models, pre_tokenizers

    tok = Tokenizer(models.WordLevel(vocab, unk_token="[UNK]"))
    tok.pre_tokenizer = pre_tokenizers.WhitespaceSplit()
    tok.save(str(d / "tokenizer.json"))
    return d


@pytest.fixture(scope="session")
def vit_dir(tmp_path_factory, rng):
    d = tmp_path_factory.mktemp("vit")
    n = lambda *s: (0.2 * rng.standard_normal(s)).astype(np.float32)  # noqa: E731
    e = "vit.embeddings."
    w = {e + "cls_token": n(1, 1, D), e + "position_embeddings": n(1, 5, D),
         e + "patch_embeddings.projection.weight": n(D, 3, 16, 16), e + "patch_embeddings.projection.bias": n(D),
         "classifier.weight": n(10, D), "classifier.bias": n(10), **_ln("vit.layernorm")}  # fmt: skip
    for i in range(L):
        p = f"vit.encoder.layer.{i}."
        w |= _ln(p + "layernorm_before") | _ln(p + "layernorm_after")
        for name, shape in [("attention.attention.query", (D, D)), ("attention.attention.key", (D, D)),
                            ("attention.attention.value", (D, D)), ("attention.output.dense", (D, D)),
                            ("intermediate.dense", (F, D)), ("output.dense", (D, F))]:  # fmt: skip
            w |= {p + name + ".weight": n(*shape), p + name + ".bias": n(shape[0])}
    save_file(w, d / "model.safetensors")
    cfg = {"num_hidden_layers": L, "hidden_size": D, "num_attention_heads": H, "intermediate_size": F,
           "patch_size": 16, "id2label": {str(i): f"class {i}" for i in range(10)}}  # fmt: skip
    (d / "config.json").write_text(json.dumps(cfg))
    pp = {"size": {"height": 40, "width": 40}, "crop_size": {"height": 32, "width": 32}, "do_center_crop": True,
          "resample": 3, "image_mean": [0.5] * 3, "image_std": [0.5] * 3}  # fmt: skip
    (d / "preprocessor_config.json").write_text(json.dumps(pp))
    return d


@pytest.fixture(scope="session")
def text_model(gpt2_dir):
    return gpt2.load("tiny-gpt2", "Tiny GPT-2", str(gpt2_dir))


@pytest.fixture(scope="session")
def vision_model(vit_dir):
    return vit.load("tiny-vit", "Tiny ViT", str(vit_dir))


@pytest.fixture
def image():
    from PIL import Image

    return Image.fromarray(np.random.default_rng(1).integers(0, 255, (50, 60, 3), dtype=np.uint8))
