# KALKI Isolated Verification Sandbox

Run from the repository root with KALKI's virtual environment:

```powershell
.\.venv\Scripts\python.exe app\verification_sandbox.py
```

Pass `--report <path>` to save the JSON report (avoid writing generated files inside tracked folders). The runner creates a temporary `APPDATA` and data folder, starts the isolated HTTP handler on an ephemeral port, runs read/write/auth/origin checks, and deletes temporary files when finished.
