# syntax=docker/dockerfile:1
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    HF_HOME=/cache/hf \
    NEUROLENS_CACHE=/cache/neurolens \
    PATH="/app/.venv/bin:$PATH"

# Dependencies first, so code changes don't invalidate this layer.
RUN --mount=type=cache,target=/root/.cache/uv \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    uv sync --locked --no-dev --extra examples --no-install-project

COPY . .
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --extra examples

# Downloads the weights and precomputes the bundled examples into the image.
ARG TEXT_MODEL=gpt2
ARG VISION_MODEL=deit-tiny
RUN neurolens build --text "$TEXT_MODEL" --vision "$VISION_MODEL" --out /app/site

ENV TEXT_MODEL=$TEXT_MODEL VISION_MODEL=$VISION_MODEL
EXPOSE 8000
CMD ["sh", "-c", "exec neurolens serve --host 0.0.0.0 --port 8000 --data /app/site/data --text \"$TEXT_MODEL\" --vision \"$VISION_MODEL\""]
