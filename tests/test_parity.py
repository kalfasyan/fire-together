"""Numerical parity with Hugging Face transformers on the real checkpoints.

Run with:  uv run --group parity pytest -m parity
"""

import numpy as np
import pytest

from neurolens import registry
from neurolens.core import forward

pytestmark = pytest.mark.parity
torch = pytest.importorskip("torch")
transformers = pytest.importorskip("transformers")


def test_gpt2_matches_transformers():
    ours = registry.load("gpt2")
    ref = transformers.GPT2LMHeadModel.from_pretrained("openai-community/gpt2").eval()
    text = "The Eiffel Tower is located in the city of"
    tr = forward(ours.core, ours.encode(text).x)
    ids = transformers.AutoTokenizer.from_pretrained("openai-community/gpt2")(text, return_tensors="pt").input_ids
    with torch.no_grad():
        out = ref(ids, output_hidden_states=True)
    for li, h in enumerate(out.hidden_states[:-1]):  # the last one is after ln_f
        np.testing.assert_allclose(tr.resid[li], h[0].numpy(), atol=2e-3, rtol=1e-3)
    np.testing.assert_allclose(ours.core.readout(tr.resid[-1]), out.logits[0].numpy(), atol=2e-2, rtol=1e-3)
    assert ours.label(int(out.logits[0, -1].argmax())) == " Paris"


@pytest.mark.parametrize("name", ["deit-tiny", "vit-base"])
def test_vit_matches_transformers(name):
    from PIL import Image

    ours = registry.load(name)
    repo = registry.MODELS[name].repo
    img = Image.fromarray(np.random.default_rng(0).integers(0, 255, (300, 260, 3), dtype=np.uint8))
    proc = transformers.AutoImageProcessor.from_pretrained(repo)
    ref = transformers.ViTForImageClassification.from_pretrained(repo).eval()
    with torch.no_grad():
        out = ref(**proc(img, return_tensors="pt"), output_hidden_states=True)
    tr = forward(ours.core, ours.encode(img).x)
    np.testing.assert_allclose(tr.resid[0], out.hidden_states[0][0].numpy(), atol=2e-2)  # resize differences
    np.testing.assert_allclose(ours.core.readout(tr.resid[-1])[0], out.logits[0].numpy(), atol=0.15)


def test_torchfile_reads_real_torch_save(tmp_path):
    from neurolens import torchfile

    a = torch.randn(4, 6)
    state = {"w": a, "t": a.t(), "h": torch.randn(3).half(), "b": torch.randn(5).bfloat16()}
    torch.save(state, tmp_path / "m.bin")
    out = torchfile.load(tmp_path / "m.bin")
    for k, v in state.items():
        np.testing.assert_array_equal(out[k], v.float().numpy() if k == "b" else v.numpy())
