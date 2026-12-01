"""Serve KALKI's Python API from a throwaway profile, for testing the desktop app safely.

No greeting, background loops or speech. Data goes to tools/dev/kalki_sandbox_data (git-ignored),
never the owner's real %APPDATA%\\KALKI. Run with the repo .venv Python:
    .venv\\Scripts\\python tools\\dev\\run_ui_review.py
"""
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, "..", "..", "app"))

home = tempfile.mkdtemp(prefix="kalki_ui_review_")
for key in ("HOME", "APPDATA", "LOCALAPPDATA", "USERPROFILE"):
    os.environ[key] = home
os.environ["KALKI_TEST_HOME"] = home
os.environ["KALKI_TEST"] = "1"
os.environ["KALKI_SANDBOX_DATA_DIR"] = os.path.join(HERE, "kalki_sandbox_data")
sys.path.insert(0, APP)
os.chdir(APP)

import uvicorn  # noqa: E402
import api_app  # noqa: E402
import events  # noqa: E402
import server  # noqa: E402

server.speak = lambda *a, **k: None
PORT = int(os.environ.get("KALKI_REVIEW_PORT", "10022"))
server.config.PORT = PORT
events.start_status_loop(server.build_status_payload)
print(f"ui review on http://localhost:{PORT} data={server.DATA_DIR}", flush=True)
uvicorn.run(
    api_app.create_app(),
    host="127.0.0.1",
    port=PORT,
    log_level="warning",
    ws="websockets-sansio",
)
