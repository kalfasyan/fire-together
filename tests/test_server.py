import io

import pytest
from fastapi.testclient import TestClient

from neurolens.server import create_app


@pytest.fixture
def client(text_model, vision_model, tmp_path):
    return TestClient(create_app(text_model, vision_model, data_dir=tmp_path / "none", cache_dir=tmp_path))


def test_serves_page(client):
    r = client.get("/")
    assert r.status_code == 200 and "Fire Together" in r.text
    assert client.get("/js/main.js").status_code == 200


def test_browser_rechecks_files(client):
    """A stale module next to new ones breaks the page; unchanged files still cost only a 304."""
    r = client.get("/js/data.js")
    assert r.headers["cache-control"] == "no-cache"
    assert client.get("/js/data.js", headers={"If-None-Match": r.headers["etag"]}).status_code == 304


def test_index_points_at_live_neuron_dictionaries(client):
    idx = client.get("/data/index.json").json()
    assert idx["examples"] == []
    url = idx["models"]["tiny-gpt2"]["neurons"]
    assert client.get("/" + url).json()["model"] == "tiny-gpt2"


def test_run_text(client):
    d = client.post("/api/run/text", json={"text": "the cat"}).json()
    assert d["kind"] == "text" and d["tokens"] == ["the", "cat"]
    assert client.post("/api/run/text", json={"text": ""}).status_code == 422


def test_run_image(client, image):
    buf = io.BytesIO()
    image.save(buf, "PNG")
    d = client.post("/api/run/image", content=buf.getvalue(), headers={"Content-Type": "image/png"}).json()
    assert d["kind"] == "vision" and d["tokens"][0] == "[CLS]"
    assert client.post("/api/run/image", content=b"nope").status_code == 415
