"""ViT / DeiT image classifiers (encoder, patches as tokens, [CLS] readout)."""

import base64
import io

import numpy as np
from PIL import Image

from .. import hub
from ..core import Block, Transformer
from . import Encoded, Model


def _preprocess(img: Image.Image, pp: dict) -> Image.Image:
    """Resize (and centre-crop) as the checkpoint's preprocessor_config says."""
    img = img.convert("RGB")
    resample = pp.get("resample", Image.BILINEAR)
    size = pp.get("size", 224)
    if isinstance(size, int):
        size = {"height": size, "width": size}
    if "shortest_edge" in size:
        r = size["shortest_edge"] / min(img.size)
        img = img.resize((round(img.size[0] * r), round(img.size[1] * r)), resample)
    else:
        img = img.resize((size["width"], size["height"]), resample)
    crop = pp.get("crop_size") if pp.get("do_center_crop", "crop_size" in pp) else None
    if crop:
        cw, ch = (crop, crop) if isinstance(crop, int) else (crop["width"], crop["height"])
        left, top = (img.size[0] - cw) // 2, (img.size[1] - ch) // 2
        img = img.crop((left, top, left + cw, top + ch))
    return img


def _jpeg_data_uri(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def load(name: str, title: str, source: str) -> Model:
    cfg = hub.config(source)
    pp = hub.config(source, "preprocessor_config.json")
    w = hub.weights(source)
    P = cfg["patch_size"]

    def lin(key: str) -> tuple[np.ndarray, np.ndarray]:  # torch Linear -> x @ W + b
        return np.ascontiguousarray(w[key + ".weight"].T), w[key + ".bias"]

    def block(i: int) -> Block:
        p = f"vit.encoder.layer.{i}."
        a = p + "attention.attention."
        (wq, bq), (wk, bk), (wv, bv) = lin(a + "query"), lin(a + "key"), lin(a + "value")
        wo, bo = lin(p + "attention.output.dense")
        w_in, b_in = lin(p + "intermediate.dense")
        w_out, b_out = lin(p + "output.dense")
        return Block(
            ln1_g=w[p + "layernorm_before.weight"], ln1_b=w[p + "layernorm_before.bias"],
            wq=wq, bq=bq, wk=wk, bk=bk, wv=wv, bv=bv, wo=wo, bo=bo,
            ln2_g=w[p + "layernorm_after.weight"], ln2_b=w[p + "layernorm_after.bias"],
            w_in=w_in, b_in=b_in, w_out=w_out, b_out=b_out,
        )  # fmt: skip

    head_w, head_b = lin("classifier")
    core = Transformer(
        blocks=[block(i) for i in range(cfg["num_hidden_layers"])],
        n_heads=cfg["num_attention_heads"],
        eps=cfg.get("layer_norm_eps", 1e-12),
        activation=cfg.get("hidden_act", "gelu"),
        causal=False,
        out_g=w["vit.layernorm.weight"],
        out_b=w["vit.layernorm.bias"],
        out_w=head_w,
        out_bias=head_b,
    )
    D = core.dims["D"]
    e = "vit.embeddings."
    patch_w = w[e + "patch_embeddings.projection.weight"].reshape(D, -1).T
    patch_b = w[e + "patch_embeddings.projection.bias"]
    cls, pos = w[e + "cls_token"].reshape(1, D), w[e + "position_embeddings"].reshape(-1, D)
    mean, std = np.array(pp["image_mean"], np.float32), np.array(pp["image_std"], np.float32)
    # Each patch filter as a P×P RGB picture: grey is zero, scaled to its own largest weight.
    f = patch_w.T.reshape(D, 3, P, P).transpose(0, 2, 3, 1)
    f = np.round(127.5 + 127.5 * f / np.abs(f).max((1, 2, 3), keepdims=True)).astype(np.uint8)
    filters = base64.b64encode(f.tobytes()).decode()
    labels = {int(k): v for k, v in cfg["id2label"].items()}

    def encode(img: Image.Image) -> Encoded:
        shown = _preprocess(img, pp)
        arr = ((np.asarray(shown, np.float32) / 255 - mean) / std).transpose(2, 0, 1)
        C, S, _ = arr.shape
        g = S // P
        patches = arr.reshape(C, g, P, g, P).transpose(1, 3, 0, 2, 4).reshape(g * g, -1)
        content = np.concatenate([cls, patches @ patch_w + patch_b])
        tokens = ["[CLS]"] + [f"patch {i // g},{i % g}" for i in range(g * g)]
        extra = {"image": _jpeg_data_uri(shown), "grid": g, "patch": P, "filters": filters}
        return Encoded(x=content + pos, content=content, tokens=tokens, extra=extra)

    return Model(name=name, title=title, kind="vision", core=core, encode=encode, label=labels.__getitem__)
