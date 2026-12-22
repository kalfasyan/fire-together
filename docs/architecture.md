# How it works

Each checkpoint is converted into one canonical layout, so text and vision models share the same forward pass and the
same page.

```mermaid
flowchart LR
  A[Checkpoint<br>GPT-2, DeiT, ViT] -->|models/*.py| B[Transformer]
  I[Text or image] -->|encode| B
  B -->|core.forward| T[Trace<br>every intermediate]
  T -->|payload.py| J[Compact JSON]
  J --> P[Web page]
```

The JSON is prepared ahead of time by `neurolens build`, or made on request by `neurolens serve`. The page reads both
the same way.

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
  web/              the page: index.html, app.css, js/*.js (no build step), logo and preview image
tests/              tiny random checkpoints in real HF formats; runs offline in about a second
```

## The page

The model has three views: the overview (`map.js`), 3D (`view3d.js`) and one layer up close (`blueprint.js`). On phones
the overview and the close-up are drawn from top to bottom (`renderTall`). All colours are CSS custom properties at the
top of `app.css`; `colors.js` reads them for the drawings.

The lesson has [its own page](lesson.md).

## Adding a model

- **Same family** (GPT-2 or ViT style): add one row to `registry.py`.
- **New family**: write one loader that maps its weights onto `core.Block` and returns an `Encoded` input.

Either way, add the model's history, citations and links to `about.js`, and run the parity check:

```bash
uv run --group parity pytest -m parity
```
