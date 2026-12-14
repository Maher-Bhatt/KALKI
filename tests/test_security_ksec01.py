"""Local HTTP routes require header authentication and never issue an API token cookie."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import sys  # noqa: E402
from pathlib import Path  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import runtime_security  # noqa: E402
import server  # noqa: E402


@pytest.fixture
def client():
    with TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}") as local_client:
        yield local_client


@pytest.mark.parametrize("path", ["/", "/index.html"])
def test_local_html_requires_authentication_and_never_sets_a_cookie(client, path):
    anonymous = client.get(path)
    assert anonymous.status_code == 401
    assert anonymous.headers.get_list("set-cookie") == []

    authenticated = client.get(path, headers={runtime_security.TOKEN_HEADER: runtime_security.get_api_token()})
    assert authenticated.status_code == 200
    assert authenticated.headers.get_list("set-cookie") == []


def test_health_remains_public_without_a_session_cookie(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.headers.get_list("set-cookie") == []


def test_protected_http_routes_only_accept_the_token_header(client):
    token = runtime_security.get_api_token()
    path = "/api/settings/get"
    assert client.get(path, headers={"Cookie": f"kalki_session={token}"}).status_code == 401
    assert client.get(path, params={"token": token}).status_code == 401
    assert client.get(path, headers={runtime_security.TOKEN_HEADER: token}).status_code == 200
