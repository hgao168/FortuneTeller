import hashlib
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import main


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.setenv("ENVIRONMENT", "demo")
    monkeypatch.setattr(main, "API_KEY", "")
    monkeypatch.setattr(main, "BETA_HASHES", set())
    with TestClient(main.app) as session:
        yield session


@pytest.fixture
def photo():
    buffer = BytesIO()
    Image.new("RGB", (32, 32)).save(buffer, "PNG")
    return ("photo.png", buffer.getvalue(), "application/octet-stream")


def test_public_routes(client, monkeypatch):
    monkeypatch.setattr(main, "API_KEY", "test-only")
    assert client.get("/health").json()["status"] == "ok"
    response = client.get("/" + main.WECHAT_VERIFY_FILE)
    assert response.headers["content-type"].startswith("text/plain")
    assert response.text == main.WECHAT_VERIFY_TOKEN


@pytest.mark.parametrize("path", ["/analyze-palm", "/match-palm"])
def test_upload_access(client, photo, monkeypatch, path):
    if path == "/analyze-palm":
        fields = {"scope": "today"}
        files = {"image": photo}
    else:
        fields = {"match_type": "friend", "person_a_birth": "1990-01-01", "person_b_birth": "1991-01-01"}
        files = {"image_a": photo, "image_b": photo}

    def submit(headers):
        return client.post(path, data=fields, files=files, headers=headers).status_code

    assert submit({}) == 200
    monkeypatch.setattr(main, "BETA_HASHES", {hashlib.sha256(b"example").hexdigest()})
    assert client.get("/health").json()["invitation_required"] is True
    assert submit({}) == 401
    assert submit({"X-Beta-Code": "incorrect"}) == 401
    assert submit({"X-Beta-Code": "example"}) == 200
    monkeypatch.setattr(main, "API_KEY", "test-only")
    assert submit({"X-API-Key": "test-only"}) == 200
    monkeypatch.setattr(main, "MAX_IMAGE_BYTES", 10)
    assert submit({"X-Beta-Code": "example"}) == 413


@pytest.mark.parametrize("language, titles", [
    ("en", {"Career", "Relationships", "Personal Growth", "Wealth"}),
    ("zh-Hans", {"事业", "人际关系", "个人成长", "财富"}),
])
def test_daily_categories(client, photo, language, titles):
    from app.analyzer.palm import _build_prompt

    response = client.post("/analyze-palm", data={"scope": "today", "language": language}, files={"image": photo})
    assert {section["title"] for section in response.json()["sections"]} == titles
    assert all(title in _build_prompt("today", language) for title in titles)


def test_invalid_photo(client):
    response = client.post("/analyze-palm", data={"scope": "year"}, files={"image": ("bad.jpg", b"bad", "image/jpeg")})
    assert response.status_code == 400


def test_missing_provider_is_not_a_reading(client, photo, monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    response = client.post("/analyze-palm", data={"scope": "month"}, files={"image": photo})
    assert response.status_code == 503
    assert response.headers["retry-after"] == "30"


def test_photo_metadata_removed():
    from app.analyzer.core import normalize_image

    source = BytesIO()
    metadata = Image.Exif()
    metadata[270] = "private description"
    Image.new("RGB", (1800, 100)).save(source, "JPEG", exif=metadata)
    with Image.open(BytesIO(normalize_image(source.getvalue()))) as clean:
        assert clean.format == "JPEG"
        assert clean.width == 1600
        assert not clean.getexif()


def test_provider_retry_is_user_initiated(client, photo, monkeypatch):
    from unittest.mock import AsyncMock
    from app.analyzer import palm

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("OPENAI_API_KEY", "test-only")
    provider = AsyncMock(side_effect=[TimeoutError(), '{}', '{"summary":"ok","sections":[{"title":"A","text":"B"}]}'])
    monkeypatch.setattr(palm, "call_openai_vision", provider)
    for expected in (503, 503, 200):
        response = client.post("/analyze-palm", data={"scope": "today"}, files={"image": photo})
        assert response.status_code == expected
    assert provider.await_count == 3
    assert response.json()["advice"] == []