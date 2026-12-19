"""Command line: `neurolens serve` and `neurolens build`."""

import argparse
import logging
import shutil
from pathlib import Path

from . import registry
from .hub import cache_dir


def _model_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--text", default="gpt2", choices=registry.names("text"))
    p.add_argument("--vision", default="deit-tiny", choices=registry.names("vision"))


def serve(args: argparse.Namespace) -> None:
    import uvicorn

    from .server import create_app

    app = create_app(
        text=registry.load(args.text),
        vision=registry.load(args.vision),
        data_dir=args.data,
        cache_dir=cache_dir(),
    )
    uvicorn.run(app, host=args.host, port=args.port)


def build(args: argparse.Namespace) -> None:
    from .examples import build as build_examples
    from .server import WEB

    build_examples(args.out / "data", args.text, args.vision)
    if args.site:  # a self-contained static site: page + data, ready to host anywhere
        shutil.copytree(WEB, args.out, dirs_exist_ok=True)


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.WARNING, format="%(message)s")
    logging.getLogger("neurolens").setLevel(logging.INFO)  # not every HTTP request
    ap = argparse.ArgumentParser(
        prog="neurolens", description="Watch real neuron activations flow through transformers."
    )
    sub = ap.add_subparsers(required=True)

    s = sub.add_parser("serve", help="serve the visualizer and run models live")
    _model_args(s)
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8000)
    s.add_argument("--data", type=Path, default=Path("site/data"), help="prebuilt examples (optional)")
    s.set_defaults(func=serve)

    b = sub.add_parser("build", help="precompute the bundled examples")
    _model_args(b)
    b.add_argument("--out", type=Path, default=Path("site"))
    b.add_argument("--site", action="store_true", help="also copy the web page, for static hosting")
    b.set_defaults(func=build)

    args = ap.parse_args(argv)
    args.func(args)
