"""Check an isolated sidecar without signing in or running a host-changing command."""

import argparse
import base64
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import wave

from websockets.exceptions import InvalidStatus, WebSocketException
from websockets.sync.client import connect

ROOT = Path(__file__).resolve().parents[2]


def request(port, path, *, token=None, cookie=None, body=None, timeout=10):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["X-KALKI-Token"] = token
    if cookie:
        headers["Cookie"] = cookie
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data, headers)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        try:
            response = opener.open(req, timeout=timeout)
        except urllib.error.HTTPError as exc:
            response = exc
        with response:
            return response.code, response.headers, json.load(response)
    except TimeoutError as exc:
        raise TimeoutError(f"{path.split('?', 1)[0]} did not respond within {timeout} seconds.") from exc
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            raise TimeoutError(f"{path.split('?', 1)[0]} did not respond within {timeout} seconds.") from exc
        raise


def detect_port(log, process, deadline):
    while time.monotonic() < deadline:
        for line in log.read_text(encoding="utf-8", errors="replace").splitlines():
            if not line.startswith("{"):
                continue
            try:
                payload = json.loads(line)
            except ValueError:
                continue
            if isinstance(payload, dict) and payload.get("type") == "kalki-sidecar-ready":
                port = payload.get("port")
                if type(port) is int and 0 < port <= 65535:
                    return port
        if process.poll() is not None:
            raise RuntimeError(f"Sidecar exited before announcing its port ({process.returncode}).")
        time.sleep(0.1)
    raise TimeoutError("Sidecar did not announce an ephemeral port.")


def verify_websocket(port, path, token, initial_type):
    url = f"ws://127.0.0.1:{port}{path}"
    for suffix in ("", "?token=invalid"):
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=5) as sock, connect(
                url + suffix, sock=sock, open_timeout=5, close_timeout=1
            ):
                raise RuntimeError(f"{path} accepted an unauthenticated WebSocket.")
        except InvalidStatus as exc:
            if exc.response.status_code != 403:
                raise RuntimeError(f"{path} rejected the handshake with HTTP {exc.response.status_code}.") from None
        except (OSError, WebSocketException):
            raise RuntimeError(f"{path} did not complete the unauthenticated handshake check.") from None

    try:
        query = urllib.parse.urlencode({"token": token})
        with socket.create_connection(("127.0.0.1", port), timeout=5) as sock, connect(
            f"{url}?{query}", sock=sock, open_timeout=5, close_timeout=1
        ) as websocket:
            if json.loads(websocket.recv(timeout=5)).get("type") != initial_type:
                raise RuntimeError(f"{path} did not send its initial {initial_type} message.")
            websocket.send(json.dumps({"type": "ping"}))
            deadline = time.monotonic() + 5
            while time.monotonic() < deadline:
                if json.loads(websocket.recv(timeout=max(0, deadline - time.monotonic()))).get("type") == "pong":
                    return
    except (OSError, ValueError, WebSocketException):
        raise RuntimeError(f"{path} failed the authenticated WebSocket exchange.") from None
    raise RuntimeError(f"{path} did not answer the WebSocket ping.")


def verify(port, token_path, nonce, process, deadline):
    while True:
        try:
            timeout = max(0.1, min(3, deadline - time.monotonic()))
            status, headers, health = request(port, "/api/health", timeout=timeout)
            break
        except (OSError, urllib.error.URLError):
            if process.poll() is not None or time.monotonic() >= deadline:
                raise RuntimeError("Sidecar announced a port but did not serve health.") from None
            time.sleep(0.1)

    token = token_path.read_text(encoding="ascii").strip()
    expected = hmac.new(token.encode("ascii"), f"{nonce}:{port}".encode("ascii"), hashlib.sha256).hexdigest()
    proof = health.get("launchProof")
    if status != 200 or health.get("ok") is not True or headers.get("Set-Cookie") or proof != expected:
        raise RuntimeError("Health response did not confirm the launched sidecar.")
    protected = "/api/tts/voices"
    query = urllib.parse.urlencode({"token": token})
    for label, status in [
        ("without credentials", request(port, protected)[0]),
        ("with a session cookie", request(port, protected, cookie=f"kalki_session={token}")[0]),
        ("with a query token", request(port, f"{protected}?{query}")[0]),
    ]:
        if status != 401:
            raise RuntimeError(f"Protected API returned HTTP {status} {label}, expected 401.")
    status, _, voices = request(port, protected, token=token)
    if status != 200 or voices.get("ok") is not True or not voices.get("voices"):
        raise RuntimeError("Protected voice catalog did not return its configured voices.")

    verify_websocket(port, "/ws/events", token, "status")
    verify_websocket(port, "/ws/voice", token, "ready")

    for text, expected_status, key, value in [
        ("what time is it", 200, "source", "local"),
        ("Explain the origin of the solar system", 403, "code", "CLOUD_SIGN_IN_REQUIRED"),
    ]:
        body = {"localOnly": True, "clientSpeech": True, "messages": [{"role": "user", "content": text}]}
        status, _, reply = request(port, "/api/chat", token=token, body=body, timeout=20)
        if status != expected_status or reply.get(key) != value:
            raise RuntimeError(f"Unexpected signed-out chat result: HTTP {status}, {key}={reply.get(key)!r}.")


def verify_local_speech(port, token):
    status, _, payload = request(
        port, "/api/voice/speak", token=token, body={"text": "Kalki voice check.", "localOnly": True}, timeout=30
    )
    if status != 200 or payload.get("ok") is not True:
        raise RuntimeError(f"Local speech failed: HTTP {status}, {payload.get('error', 'no details')}.")
    provider = payload.get("provider")
    if provider not in {"windows-sapi", "piper", "linux-local"} or payload.get("mime") != "audio/wav":
        raise RuntimeError(f"Expected local WAV audio, received provider {provider!r}.")
    try:
        audio = base64.b64decode(payload.get("audio", ""), validate=True)
        with wave.open(io.BytesIO(audio), "rb") as stream:
            frames = stream.readframes(stream.getnframes())
            if not frames or len(frames) != stream.getnframes() * stream.getnchannels() * stream.getsampwidth():
                raise ValueError("empty or truncated sample data")
    except (EOFError, ValueError, wave.Error) as exc:
        raise RuntimeError(f"Local speech returned an invalid WAV: {exc}.") from exc
    print(f"Local speech returned a valid, nonempty WAV from {provider}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sidecar", type=Path, help="Optional path to a packaged KALKI_Server executable.")
    parser.add_argument("--check-speech", action="store_true", help="Require valid audio from a local speech engine.")
    parser.add_argument("--check-hardware", action="store_true", help="Also exercise the host hardware inventory.")
    args = parser.parse_args()
    command = [str(args.sidecar.resolve(strict=True))] if args.sidecar else [sys.executable, "-u", str(ROOT / "app/server.py")]
    with tempfile.TemporaryDirectory(prefix="kalki-smoke-") as tmp:
        profile = Path(tmp)
        log = profile / "sidecar.log"
        nonce = secrets.token_hex(32)
        env = {
            **os.environ,
            "KALKI_PORT": "0",
            "KALKI_LAUNCH_NONCE": nonce,
            "KALKI_TEST": "1",
            "KALKI_SANDBOX_DATA_DIR": str(profile),
            "KALKI_ELECTRON_HOST": "1",
            "KALKI_LEGACY_HTTP": "0",
            "GROQ_API_KEY": "",
        }
        # The frozen runtime loads its config separately from KALKI_SANDBOX_DATA_DIR.
        for variable in ("HOME", "APPDATA", "LOCALAPPDATA", "USERPROFILE", "XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"):
            env[variable] = str(profile)
        with log.open("w", encoding="utf-8") as stream:
            process = subprocess.Popen(command, cwd=profile, env=env, stdout=stream, stderr=subprocess.STDOUT)
            deadline = time.monotonic() + 60
            try:
                port = detect_port(log, process, deadline)
                token_path = profile / "api_token.txt"
                verify(port, token_path, nonce, process, deadline)
                if args.check_speech:
                    verify_local_speech(port, token_path.read_text(encoding="ascii").strip())
                if args.check_hardware:
                    status, _, hardware = request(port, "/api/system/capabilities", token=token_path.read_text(encoding="ascii").strip(), timeout=45)
                    if status != 200 or hardware.get("ok") is not True:
                        raise RuntimeError(f"Hardware inventory failed: HTTP {status}.")
                    print("Hardware inventory responded.")
            except (OSError, ValueError, RuntimeError) as exc:
                parser.exit(1, f"Sidecar smoke failed: {exc}\n")
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
    print("Ephemeral port, launch proof, HTTP and WebSocket authentication, and signed-out routing passed.")


if __name__ == "__main__":
    main()
