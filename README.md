# NeuroLens

Watch real neuron activations flow through a transformer, layer by layer, for text (GPT-2)
and images (ViT / DeiT). Scrub or play through depth, see which MLP neurons fire and how
strongly, follow one token or image patch, and pin any neuron to inspect it.

The forward pass is about a hundred lines of NumPy (`core.py`), shared by text and vision models, so every
number on screen is something students can read in the code.

**[Try it in your browser](https://fire-together.vercel.app)**, on a phone or a computer, with nothing to install.

## Quick start

```bash
uv sync --extra examples        # Python 3.10+, CPU only
uv run neurolens build          # download weights, precompute examples into site/data
uv run neurolens serve          # http://localhost:8000, live on your own text and images
```

Other models: `--text distilgpt2`, `--vision deit-small` or `--vision vit-base`.

Static hosting (no Python at view time): `uv run neurolens build --site --out public/`.

### On your phone

The page works on phones and tablets. A static build (`--site`) opens on any device from any host. To reach the live
server from a phone on the same Wi-Fi:

```bash
uv run neurolens serve --host 0.0.0.0           # then open http://<your computer's IP>:8000 on the phone
```

The server has no login, so do this only on a network you trust.

### Public website

`vercel.json` builds the static site on [Vercel](https://vercel.com) with `scripts/build-site.sh`. Setup and limits:
[docs/site.md](docs/site.md).

### Docker

```bash
docker build -t neurolens .                         # bakes weights and examples into the image
docker run -p 8000:8000 neurolens
docker build --build-arg VISION_MODEL=vit-base -t neurolens:vit-base .
```

## Layout

```
src/neurolens/
  core.py           canonical Block/Transformer, forward() → Trace, neuron_directions()
  ops.py            layernorm, softmax, GELU variants
  models/gpt2.py    checkpoint → canonical weights + tokenizer encoder
  models/vit.py     checkpoint → canonical weights + image encoder
  registry.py       supported checkpoints (one row per model)
  hub.py            local dir or Hugging Face repo; safetensors, else pytorch_model.bin
  torchfile.py      reads pytorch_model.bin without torch (refuses anything but tensors)
  payload.py        Trace → compact JSON (float16 activations, logit lens)
  store.py          data directory layout (index.json, examples, neuron dictionaries)
  examples.py       bundled prompts and images
  server.py         FastAPI: /api/run/text, /api/run/image, /api/neurons/{model}, static page
  cli.py            `neurolens serve` / `neurolens build`
  web/              the page: index.html, app.css, js/*.js (no build step)
tests/              tiny random checkpoints in real HF formats; runs offline in under a second
```

Adding a model of an existing family is one row in `registry.py`. A new family needs one
loader that maps its weights onto `core.Block` and returns an `Encoded` input.

## Development

```bash
uv sync --extra examples
uv run pytest                                 # unit + server + build tests
uv run ruff format && uv run ruff check
uv run --group parity pytest -m parity        # NumPy vs transformers on real weights (needs network)
```

CI runs lint, tests, the parity check and a Docker build.

## The guided lesson

The page opens with a lesson in six chapters that animates the current example step by step: the question, input,
attention, neurons, the answer, and a conclusion that returns to the question. `lessons.js` holds the words (captions,
idea boxes, common mistakes, expandable sections, quick checks), `scenes.js` the pictures, and `lesson.js` plays them.
To add a step, add a caption and a scene at the same position in both.

A step can also have an `ask` (the student predicts before the picture plays) or a `knob` (a slider that redraws the
picture). The introduction and conclusion are not steps of the model, so they live in `S.guide`, not on the depth
slider. Running all layers (`app.tour`) uses the short captions in `TOUR` and the speeds in `PACES`. On a keyboard, ← and → move through the lesson; on a phone, swipe the picture.

The model itself has three views: the overview (`map.js`), 3D (`view3d.js`) and one layer up close
(`blueprint.js`). On phones the overview and the close-up are drawn from top to bottom (`renderTall`). `about.js` holds each model's history, citations and links; add an entry there when you add a
checkpoint to `registry.py`.

## Notes on what you see

- **MLP neurons**: post-GELU activations, one square per neuron. GELU rarely gives exact
  zeros, so "firing" means above a threshold you set; this is the honest view of sparsity.
- **Residual stream**: colour is scaled to the bulk of the values, so the few huge
  "massive activation" dimensions saturate.
- **Logit lens**: the residual stream after each layer, passed through the final LayerNorm
  and the output projection.
- **Pinned neuron outputs**: the neuron's write direction times the final LayerNorm gain,
  projected onto outputs (direct logit attribution; ignores normalisation).
- Activations are stored as float16, attention as 8-bit probabilities. Images keep the head-mean
  attention plus each head's [CLS] row instead of every head's 197×197 matrix.

## Next: training and LoRA

`Trace` already holds every intermediate. Planned extensions plug into the same page:
gradients per neuron (backward pass) for training, checkpoints as the slider axis
(Pythia ships 154), and base-vs-adapter diffs with the rank-r `B·A` factors for LoRA.

## License

[MIT](LICENSE) © 2026 Ioannis Kalfas. Use, change and share it freely, as long as you keep the copyright notice.
The model weights are downloaded separately and have their own licenses; see each model card.
