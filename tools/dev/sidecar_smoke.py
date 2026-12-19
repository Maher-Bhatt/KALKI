"""Check an isolated sidecar without signing in or running a host-changing command."""

import argparse
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]


def request(port, path, *, token=None, body=None, timeout=10):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["X-KALKI-Token"] = token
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
        raise TimeoutError(f"{path} did not respond within {timeout} seconds.") from exc
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            raise TimeoutError(f"{path} did not respond within {timeout} seconds.") from exc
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
    if request(port, "/api/system/capabilities")[0] != 401:
        raise RuntimeError("Protected API accepted a request without the sidecar token.")
    if request(port, "/api/system/capabilities", token=token)[0] != 200:
        raise RuntimeError("Protected API rejected its sidecar token.")

    for text, expected_status, key, value in [
        ("what time is it", 200, "source", "local"),
        ("Explain the origin of the solar system", 403, "code", "CLOUD_SIGN_IN_REQUIRED"),
    ]:
        body = {"localOnly": True, "clientSpeech": True, "messages": [{"role": "user", "content": text}]}
        status, _, reply = request(port, "/api/chat", token=token, body=body, timeout=20)
        if status != expected_status or reply.get(key) != value:
            raise RuntimeError(f"Unexpected signed-out chat result: HTTP {status}, {key}={reply.get(key)!r}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sidecar", type=Path, help="Optional path to a packaged KALKI_Server executable.")
    args = parser.parse_args()
    command = [str(args.sidecar.resolve(strict=True))] if args.sidecar else [sys.executable, "-u", str(ROOT / "app/server.py")]
    with tempfile.TemporaryDirectory(prefix="kalki-smoke-") as tmp:
        profile = Path(tmp)
        log = profile / "sidecar.log"
        nonce = secrets.token_hex(32)
        env = {**os.environ, "KALKI_PORT": "0", "KALKI_LAUNCH_NONCE": nonce, "KALKI_TEST": "1",
               "KALKI_SANDBOX_DATA_DIR": str(profile), "KALKI_ELECTRON_HOST": "1", "KALKI_LEGACY_HTTP": "0"}
        with log.open("w", encoding="utf-8") as stream:
            process = subprocess.Popen(command, cwd=profile, env=env, stdout=stream, stderr=subprocess.STDOUT)
            deadline = time.monotonic() + 60
            try:
                port = detect_port(log, process, deadline)
                verify(port, profile / "api_token.txt", nonce, process, deadline)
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
    print("Ephemeral port, launch proof, API authentication and signed-out routing passed.")


if __name__ == "__main__":
    main()
