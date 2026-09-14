from fastapi.testclient import TestClient

from app.main import app


def test_healthz_returns_a_healthy_payload() -> None:
    client = TestClient(app)

    response = client.get("/healthz")

    assert response.status_code == 200
    assert response.json() == {"service": "ai-worker", "status": "ok"}
