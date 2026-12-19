import json

from neurolens import cli, examples, registry


def test_build_writes_a_static_site(tmp_path, monkeypatch, text_model, vision_model, image):
    monkeypatch.setattr(registry, "load", lambda name: text_model if name == "gpt2" else vision_model)
    monkeypatch.setattr(examples, "_image", lambda filename: image)

    cli.main(["build", "--out", str(tmp_path), "--site"])

    index = json.loads((tmp_path / "data" / "index.json").read_text())
    assert {e["kind"] for e in index["examples"]} == {"text", "vision"}
    assert len(index["examples"]) == len(examples.TEXT) + len(examples.IMAGES)
    for e in index["examples"]:
        assert (tmp_path / e["file"]).is_file()
    for m in index["models"].values():
        assert (tmp_path / m["neurons"]).is_file()
    assert (tmp_path / "index.html").is_file() and (tmp_path / "js" / "main.js").is_file()
