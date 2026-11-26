from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    """Verify GET /health returns structured service health payload."""
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "job-seeker-ai-service"
    assert "version" in payload
    assert "environment" in payload
    assert "timestamp" in payload
