"""Read a PyTorch ``state_dict`` (``pytorch_model.bin``) into NumPy without installing torch.

Many older Hub checkpoints ship only this format. The file is a zip holding a pickle
plus raw tensor bytes. The unpickler below accepts only the handful of names a plain
state_dict uses and refuses everything else, so a malicious pickle cannot run code
(the same idea as ``torch.load(weights_only=True)``).
"""

import pickle
import zipfile
from collections import OrderedDict
from pathlib import Path

import numpy as np

_STORAGE_DTYPES = {
    "FloatStorage": np.float32,
    "HalfStorage": np.float16,
    "BFloat16Storage": "bfloat16",
    "DoubleStorage": np.float64,
    "LongStorage": np.int64,
    "IntStorage": np.int32,
    "ShortStorage": np.int16,
    "ByteStorage": np.uint8,
    "CharStorage": np.int8,
    "BoolStorage": np.bool_,
}


def _rebuild_tensor(storage: np.ndarray, offset: int, size: tuple, stride: tuple, *_) -> np.ndarray:
    if not size:  # scalar
        return storage[offset].copy()
    view = np.lib.stride_tricks.as_strided(
        storage[offset:], shape=size, strides=[s * storage.itemsize for s in stride], writeable=False
    )
    return view.copy()


def _rebuild_parameter(data: np.ndarray, *_) -> np.ndarray:
    return data


_ALLOWED = {
    ("collections", "OrderedDict"): OrderedDict,
    ("torch._utils", "_rebuild_tensor_v2"): _rebuild_tensor,
    ("torch._utils", "_rebuild_parameter"): _rebuild_parameter,
}


def _decode(raw: bytes, dtype) -> np.ndarray:
    if dtype == "bfloat16":  # bf16 is the top half of a float32
        return (np.frombuffer(raw, np.uint16).astype(np.uint32) << 16).view(np.float32)
    return np.frombuffer(raw, dtype)


def load(path: str | Path) -> dict[str, np.ndarray]:
    with zipfile.ZipFile(path) as zf:
        pkl = next((n for n in zf.namelist() if n.endswith("/data.pkl")), None)
        if pkl is None:
            raise ValueError(f"{path}: not a zip-format PyTorch checkpoint (saved by torch < 1.6?)")
        prefix = pkl[: -len("data.pkl")]

        class Unpickler(pickle.Unpickler):
            def find_class(self, module: str, name: str):
                if (module, name) in _ALLOWED:
                    return _ALLOWED[module, name]
                if module == "torch" and name in _STORAGE_DTYPES:
                    return name  # a storage-type token, resolved in persistent_load
                raise pickle.UnpicklingError(f"refusing to load {module}.{name}")

            def persistent_load(self, pid):
                kind, storage_type, key, _location, _numel = pid
                if kind != "storage" or storage_type not in _STORAGE_DTYPES:
                    raise pickle.UnpicklingError(f"unsupported storage {pid!r}")
                return _decode(zf.read(f"{prefix}data/{key}"), _STORAGE_DTYPES[storage_type])

        with zf.open(pkl) as f:
            state = Unpickler(f).load()
    return {k: np.asarray(v) for k, v in state.items()}
