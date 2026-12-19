import json
from contextlib import contextmanager
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@contextmanager
def _shell(tmp_path: Path, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("AIRA_MODEL", raising=False)
    monkeypatch.delenv("AIRA_DATA_DIR", raising=False)
    with TestClient(
        create_app(
            frontend_dir=tmp_path,
            data_dir=tmp_path / "data",
            env_file=tmp_path / "missing.env",
        )
    ) as client:
        yield client


def test_liveness_is_available_without_credentials(monkeypatch, tmp_path):
    with _shell(tmp_path, monkeypatch) as client:
        response = client.get("/health/live")
        alias = client.get("/health")
        models = client.get("/v1/models")
    assert response.status_code == alias.status_code == 200
    assert response.json() == alias.json() == {"status": "alive"}
    assert models.status_code == 200
    assert models.json() == {"object": "list", "data": []}


def test_model_list_names_the_configured_model_without_the_key(monkeypatch, tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text("OPENAI_API_KEY=local-test-key\nAIRA_MODEL=proxy-model\n")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("AIRA_MODEL", raising=False)
    with TestClient(
        create_app(frontend_dir=tmp_path, data_dir=tmp_path / "data", env_file=env_file)
    ) as client:
        body = client.get("/v1/models").json()
    assert [item["id"] for item in body["data"]] == ["proxy-model"]
    assert "local-test-key" not in json.dumps(body)


def test_unconfigured_application_never_reports_ready(monkeypatch, tmp_path):
    with _shell(tmp_path, monkeypatch) as client:
        for _ in range(3):
            response = client.get("/health/ready")
            assert response.status_code == 503
            body = response.json()
            assert body["ready"] is False
            assert body["provider"]["status"] == "unverified"
            assert any("OPENAI_API_KEY" in item for item in body["missing_prerequisites"])
        assert client.post("/api/assessments", json={}).status_code == 422


@pytest.mark.parametrize("name", ["AIRA_WORKFLOW_STAGE_TIMEOUT_SECONDS", "AIRA_BUILD_MAX_CALLS"])
def test_invalid_limits_leave_liveness_available_without_accepting_jobs(
    tmp_path, monkeypatch, name
):
    monkeypatch.setenv(name, "invalid-private-value")
    monkeypatch.setenv("OPENAI_API_KEY", "test-only")
    monkeypatch.setenv("AIRA_MODEL", "fixture-model")
    with TestClient(create_app(data_dir=tmp_path, env_file=tmp_path / "missing")) as client:
        assert client.get("/health/live").status_code == 200
        response = client.get("/health/ready")
        assert response.status_code == 503
        assert name in response.text
        assert "invalid-private-value" not in response.text
        assert client.post("/api/documents/any/builds").status_code == 503


def test_built_ui_and_health_share_one_origin(monkeypatch, tmp_path: Path):
    (tmp_path / "index.html").write_text("<h1>Aira test build</h1>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets/app.js").write_text("export const app = 'aira';")
    with _shell(tmp_path, monkeypatch) as client:
        assert "Aira test build" in client.get("/").text
        assert client.get("/assets/app.js").status_code == 200
        assert client.get("/health/live").status_code == 200
        assert client.get("/health/ready").status_code == 503
        missing_route = client.get("/api/unknown")
        assert missing_route.status_code == 404
        assert missing_route.headers["X-Request-ID"].startswith("req-")
        assert client.get("/../pyproject.toml").status_code == 404
