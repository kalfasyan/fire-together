<p align="center">
  <a href="https://fire-together.vercel.app"><img src="src/neurolens/web/logo.svg" width="112" alt="Fire Together logo: two connected neurons, both lit"></a>
</p>

<h1 align="center">Fire Together</h1>

<p align="center"><b>Watch real neurons light up inside a transformer, layer by layer.</b><br>
A guided, interactive look inside GPT-2 (text) and vision transformers (images).</p>

<p align="center">
  <a href="https://fire-together.vercel.app"><b>▶ Try it in your browser</b></a> ·
  <a href="#run-it-on-your-own-text-and-images">Run it yourself</a> ·
  <a href="docs/README.md">Docs</a>
</p>

<p align="center">
  <a href="https://github.com/kalfasyan/fire-together/actions/workflows/ci.yml"><img src="https://github.com/kalfasyan/fire-together/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-8fc1c0" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/python-3.10%2B-e39a84" alt="Python 3.10 or newer">
</p>

<a href="https://fire-together.vercel.app"><img src="docs/images/demo.gif" width="960" alt="The lesson following one sentence through GPT-2: attention gathers information from 'Eiffel Tower', neurons fire and push toward certain words, and the model answers 'Paris'"></a>

Give a model "The Eiffel Tower is located in the city of" and it answers "Paris". Fire Together shows what happens in
between. Nothing on screen is made up: every number comes from a real model, and the forward pass behind it is about a
hundred lines of NumPy that you can read in [`core.py`](src/neurolens/core.py).

## What you can do

- **Follow the lesson.** Six short chapters take one example from question to answer, with predictions to make, sliders
  to drag, common mistakes and quick checks.
- **Move through the model.** Play or scrub through its depth as an overview, in 3D, or one layer up close.
- **Inspect any neuron.** See which ones fire and how strongly, then pin one to follow it across the whole input.
- **Switch between text and images.** The same code runs GPT-2 on words and DeiT or ViT on image patches.

It works on phones and computers, with nothing to install.

## Run it on your own text and images

The website shows prepared examples. To use your own input, run it locally. You need
[uv](https://docs.astral.sh/uv/); a CPU is enough.

```bash
git clone https://github.com/kalfasyan/fire-together
cd fire-together
uv sync --extra examples        # Python 3.10+
uv run neurolens build          # download the weights and prepare the examples
uv run neurolens serve          # open http://localhost:8000
```

The Python package and its command are called `neurolens`. Other models, phones and Docker are covered in
[Running it](docs/running.md).

## Documentation

| Page | What it covers |
|:--|:--|
| [Running it](docs/running.md) | Models, live mode, phones, Docker, static builds |
| [Reading the numbers](docs/reading-the-numbers.md) | What the colours and values mean, and where they are approximations |
| [How it works](docs/architecture.md) | Code layout, data flow, adding a model |
| [Editing the lesson](docs/lesson.md) | Chapters, steps, questions and sliders |
| [The public website](docs/site.md) | How the hosted version is built and deployed |

## Development

```bash
uv sync --extra examples
uv run pytest                                 # unit, server and build tests, offline
uv run ruff format && uv run ruff check
uv run --group parity pytest -m parity        # NumPy vs transformers on real weights (needs network)
```

CI runs the linter, the tests, the parity check, the website build and a Docker build.

## What's next: training and LoRA

`Trace` already holds every intermediate value. Planned extensions plug into the same page: gradients per neuron
(backward pass) for training, checkpoints as the slider axis (Pythia ships 154), and base-vs-adapter diffs with the
rank-r `B·A` factors for LoRA.

## The name

From the neuroscience saying "cells that fire together wire together", a summary of Donald Hebb's idea of how brains
learn.

## License

[MIT](LICENSE) © 2026 Ioannis Kalfas. Use, change and share it freely, as long as you keep the copyright notice.
The model weights are downloaded separately and have their own licenses; see each model card.
