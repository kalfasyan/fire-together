# Running it

You need [uv](https://docs.astral.sh/uv/) and Python 3.10 or newer. Everything runs on a CPU.

```bash
uv sync --extra examples        # the extra adds the sample images
uv run neurolens build          # download the weights, prepare the examples in site/data
uv run neurolens serve          # http://localhost:8000
```

With the server running, the page also shows a text box and an image upload, and runs the model live on what you enter.
`build` is optional: without it, `serve` still works on your own input but has no prepared examples.

## Models

| Kind | Name | Model |
|:--|:--|:--|
| `--text` | `gpt2` (default) | GPT-2 small |
| `--text` | `distilgpt2` | DistilGPT-2 |
| `--vision` | `deit-tiny` (default) | DeiT-tiny |
| `--vision` | `deit-small` | DeiT-small |
| `--vision` | `vit-base` | ViT-B/16 |

Pass the same choice to both commands:

```bash
uv run neurolens build --text distilgpt2 --vision vit-base
uv run neurolens serve --text distilgpt2 --vision vit-base
```

To add another one, see [Adding a model](architecture.md#adding-a-model).

## On your phone

The [public website](https://fire-together.vercel.app) works on phones and tablets. To reach your own live server from
a phone on the same Wi-Fi:

```bash
uv run neurolens serve --host 0.0.0.0           # then open http://<your computer's IP>:8000 on the phone
```

The server has no login, so do this only on a network you trust.

## Docker

```bash
docker build -t fire-together .                     # bakes weights and examples into the image
docker run -p 8000:8000 fire-together
docker build --build-arg VISION_MODEL=vit-base -t fire-together:vit-base .
```

## Without a server

```bash
uv run neurolens build --site --out public/
```

This writes the page and the prepared examples as plain files that any static host can serve. Visitors can explore the
examples but can't run their own input. [The public website](site.md) is built this way.
