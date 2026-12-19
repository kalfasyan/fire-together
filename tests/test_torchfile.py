"""The torch-free pytorch_model.bin reader, checked against files in PyTorch's exact zip layout."""

import io
import pickle
import sys
import types
import zipfile
from typing import NamedTuple

import numpy as np
import pytest

from neurolens import hub, torchfile
from neurolens.models import vit


class View(NamedTuple):
    """A tensor that is a strided view into a larger storage, as torch saves it."""

    base: np.ndarray
    offset: int
    shape: tuple
    strides: tuple  # in elements


def save_torch_zip(state: dict[str, np.ndarray], path) -> None:
    """Write ``state`` as torch.save would, using stand-in ``torch`` modules for the pickled names."""
    torch, utils = types.ModuleType("torch"), types.ModuleType("torch._utils")
    storages = {np.dtype(np.float32): "FloatStorage", np.dtype(np.float16): "HalfStorage"}
    for name in storages.values():
        setattr(torch, name, type(name, (), {"__module__": "torch"}))

    def _rebuild_tensor_v2(*args):  # never called while saving
        raise AssertionError

    _rebuild_tensor_v2.__module__, _rebuild_tensor_v2.__qualname__ = "torch._utils", "_rebuild_tensor_v2"
    utils._rebuild_tensor_v2 = _rebuild_tensor_v2
    torch._utils = utils

    blobs = {}

    class Tensor:
        def __init__(self, v):
            if not isinstance(v, View):
                v = np.ascontiguousarray(v)
                v = View(v, 0, v.shape, tuple(s // v.itemsize for s in v.strides))
            self.v = v

        def __reduce__(self):
            base, offset, shape, strides = self.v
            key = str(len(blobs))
            blobs[key] = np.ascontiguousarray(base).tobytes()
            storage = ("storage", getattr(torch, storages[base.dtype]), key, "cpu", base.size)
            return _rebuild_tensor_v2, (storage, offset, tuple(shape), tuple(strides), False, {})

    class Pickler(pickle.Pickler):
        def persistent_id(self, obj):
            return obj if isinstance(obj, tuple) and obj and obj[0] == "storage" else None

    saved = {k: sys.modules.get(k) for k in ("torch", "torch._utils")}
    sys.modules.update({"torch": torch, "torch._utils": utils})
    try:
        buf = io.BytesIO()
        Pickler(buf, protocol=2).dump({k: Tensor(v) for k, v in state.items()})
    finally:
        for k, v in saved.items():
            sys.modules.pop(k) if v is None else sys.modules.__setitem__(k, v)
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("archive/data.pkl", buf.getvalue())
        for key, raw in blobs.items():
            zf.writestr(f"archive/data/{key}", raw)


def test_round_trip(tmp_path):
    rng = np.random.default_rng(0)
    state = {"w": rng.standard_normal((3, 4)).astype(np.float32), "h": rng.standard_normal(5).astype(np.float16)}
    save_torch_zip(state, tmp_path / "m.bin")
    out = torchfile.load(tmp_path / "m.bin")
    np.testing.assert_array_equal(out["w"], state["w"])
    np.testing.assert_array_equal(out["h"], state["h"])


def test_strided_views(tmp_path):
    """A transposed tensor shares its storage and is described by offset + strides."""
    base = np.arange(12, dtype=np.float32)
    save_torch_zip({"t": View(base, offset=2, shape=(2, 3), strides=(1, 2))}, tmp_path / "v.bin")
    np.testing.assert_array_equal(torchfile.load(tmp_path / "v.bin")["t"], [[2, 4, 6], [3, 5, 7]])


def test_refuses_code(tmp_path):
    class Evil:
        def __reduce__(self):
            return (print, ("pwned",))

    with zipfile.ZipFile(tmp_path / "evil.bin", "w") as zf:
        zf.writestr("archive/data.pkl", pickle.dumps({"x": Evil()}, protocol=2))
    with pytest.raises(pickle.UnpicklingError):
        torchfile.load(tmp_path / "evil.bin")


def test_vit_loads_from_pytorch_bin(vit_dir, tmp_path, vision_model, image):
    """A repo with only pytorch_model.bin gives the same model as its safetensors twin."""
    from safetensors.numpy import load_file

    for f in ("config.json", "preprocessor_config.json"):
        (tmp_path / f).write_bytes((vit_dir / f).read_bytes())
    save_torch_zip(load_file(vit_dir / "model.safetensors"), tmp_path / "pytorch_model.bin")
    assert not (tmp_path / "model.safetensors").exists()
    m = vit.load("tiny-vit", "Tiny ViT", str(tmp_path))
    np.testing.assert_allclose(m.encode(image).x, vision_model.encode(image).x, rtol=1e-6)


def test_missing_weights_is_a_clear_error(tmp_path):
    with pytest.raises(FileNotFoundError, match="none of"):
        hub.weights(str(tmp_path))
