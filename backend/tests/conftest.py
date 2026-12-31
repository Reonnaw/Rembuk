import base64
import io
import json

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.agents.mock import mock_team
from app.config import Settings
from app.main import create_app

DISCUSSION = "44444444-4444-4444-4444-444444444444"
ARTWORK = "33333333-3333-3333-3333-333333333333"


def png(size=(8, 6), color=(10, 20, 200, 255)) -> bytes:
    out = io.BytesIO()
    Image.new("RGBA", size, color).save(out, "PNG")
    return out.getvalue()


def body(**changes):
    """A request as the website sends it, with columns the backend does not know."""
    request = {
        "artwork": {
            "id": ARTWORK,
            "user_id": "u",
            "title": "Low Tide",
            "description": None,
            "image_path": "u/a",
            "mime_type": "image/png",
            "byte_size": 100,
            "width": 8,
            "height": 6,
            "created_at": "2026-01-01T00:00:00Z",
        },
        "discussion": {
            "id": DISCUSSION,
            "user_id": "u",
            "artwork_id": ARTWORK,
            "objective": "prepare_for_selling",
            "intention": "Kesepian, bukan ketenangan.",
            "desired_outcome": "Menjual cetakan dalam jumlah kecil.",
            "status": "running",
            "agents": [],
            "plan_reason": None,
            "created_at": "2026-01-01T00:00:00Z",
        },
        "messages": [],
        "image_url": "data:image/png;base64," + base64.b64encode(png()).decode(),
    }
    discussion = changes.pop("discussion", {})
    request["discussion"].update(discussion)
    request.update(changes)
    return request


def note(text, id="note-1", agents=()):
    return {
        "id": id,
        "author": "artist",
        "body": text,
        "requested_agents": list(agents),
        "market_notes": [],
    }


def events(response) -> list[dict]:
    return [json.loads(line) for line in response.text.split("\n") if line.strip()]


def run(client, request=None, **changes) -> list[dict]:
    response = client.post(f"/v1/discussions/{DISCUSSION}/runs", json=request or body(**changes))
    assert response.status_code == 200, response.text
    return events(response)


def messages_from(found) -> list[dict]:
    """The rows the website saves for these events."""
    return [
        {"id": f"m{i}", "author": e["author"], "body": e["body"], "market_notes": e["market_notes"]}
        for i, e in enumerate(found)
        if e["type"] == "message"
    ]


@pytest.fixture
def demo_settings():
    return Settings(_env_file=None, demo_mode=True)


@pytest.fixture
def team():
    return mock_team(pause_s=0)


@pytest.fixture
def client(demo_settings, team):
    with TestClient(create_app(demo_settings, team=team)) as client:
        yield client
