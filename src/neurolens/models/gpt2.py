"""GPT-2 family (decoder-only, causal, tied unembedding)."""

import numpy as np

from .. import hub
from ..core import Block, Transformer
from . import Encoded, Model

MAX_TOKENS = 64


def load(name: str, title: str, source: str) -> Model:
    cfg = hub.config(source)
    w = hub.weights(source, strip_prefix="transformer.")
    from tokenizers import Tokenizer

    tok = Tokenizer.from_file(str(hub.path(source, "tokenizer.json")))

    def block(i: int) -> Block:
        p = f"h.{i}."
        wq, wk, wv = np.split(w[p + "attn.c_attn.weight"], 3, axis=1)
        bq, bk, bv = np.split(w[p + "attn.c_attn.bias"], 3)
        return Block(
            ln1_g=w[p + "ln_1.weight"], ln1_b=w[p + "ln_1.bias"],
            wq=np.ascontiguousarray(wq), bq=bq,
            wk=np.ascontiguousarray(wk), bk=bk,
            wv=np.ascontiguousarray(wv), bv=bv,
            wo=w[p + "attn.c_proj.weight"], bo=w[p + "attn.c_proj.bias"],
            ln2_g=w[p + "ln_2.weight"], ln2_b=w[p + "ln_2.bias"],
            w_in=w[p + "mlp.c_fc.weight"], b_in=w[p + "mlp.c_fc.bias"],
            w_out=w[p + "mlp.c_proj.weight"], b_out=w[p + "mlp.c_proj.bias"],
        )  # fmt: skip

    wte, wpe = w["wte.weight"], w["wpe.weight"]
    core = Transformer(
        blocks=[block(i) for i in range(cfg["n_layer"])],
        n_heads=cfg["n_head"],
        eps=cfg.get("layer_norm_epsilon", 1e-5),
        activation=cfg.get("activation_function", "gelu_new"),
        causal=True,
        out_g=w["ln_f.weight"],
        out_b=w["ln_f.bias"],
        out_w=np.ascontiguousarray(wte.T),
    )

    def label(i: int) -> str:
        return tok.decode([int(i)])

    def encode(text: str) -> Encoded:
        ids = tok.encode(text).ids[: min(MAX_TOKENS, len(wpe))]
        if not ids:
            raise ValueError("empty input")
        content = wte[ids]
        return Encoded(x=content + wpe[: len(ids)], content=content, tokens=[label(i) for i in ids], extra={"ids": ids})

    return Model(name=name, title=title, kind="text", core=core, encode=encode, label=label)
