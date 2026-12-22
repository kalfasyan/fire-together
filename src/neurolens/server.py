"""HTTP API + static web page. Runs the models live on posted text or images."""

import io
import threading
from importlib.resources import files
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

from . import payload
from .models import Model
from .store import neurons_file, read_index

WEB = Path(str(files("neurolens") / "web"))
MAX_IMAGE_BYTES = 20_000_000


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


def create_app(text: Model, vision: Model, data_dir: Path, cache_dir: Path) -> FastAPI:
    app = FastAPI(title="Fire Together")
    models = {m.name: m for m in (text, vision)}

    # Warm the neuron dictionaries in the background; requests build them on demand otherwise.
    for m in models.values():
        threading.Thread(target=neurons_file, args=(m, cache_dir), daemon=True).start()

    @app.middleware("http")
    async def revalidate(request: Request, call_next):
        """Browsers may keep files but must ask if they changed, so page modules never mix versions."""
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-cache"
        return response

    @app.get("/api/config")
    def config() -> dict:
        return {"live": True, "text": text.name, "vision": vision.name}

    @app.get("/data/index.json")
    def index() -> dict:
        idx = read_index(data_dir)
        idx["models"] = {name: {"neurons": f"api/neurons/{name}"} for name in models}
        return idx

    @app.get("/api/neurons/{name}")
    def neurons(name: str) -> FileResponse:
        if name not in models:
            raise HTTPException(404, "unknown model")
        return FileResponse(neurons_file(models[name], cache_dir), media_type="application/json")

    @app.post("/api/run/text")
    def run_text(body: TextIn) -> dict:
        try:
            return payload.run(text, body.text, body.text[:40])
        except ValueError as e:
            raise HTTPException(422, str(e)) from e

    @app.post("/api/run/image")
    async def run_image(request: Request) -> dict:
        raw = await request.body()
        if len(raw) > MAX_IMAGE_BYTES:
            raise HTTPException(413, "image too large")
        try:
            img = Image.open(io.BytesIO(raw))
            img.load()
        except (UnidentifiedImageError, OSError) as e:
            raise HTTPException(415, "not a readable image") from e
        return await run_in_threadpool(payload.run, vision, img, "upload")

    if data_dir.is_dir():
        app.mount("/data", StaticFiles(directory=data_dir), name="data")
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
    return app
