# KALKI v2.5.0 Windows Screen Intelligence & Packaging Benchmarks

Measured on local Windows host (`os=10.0.26300`, `x64`, Python 3.13.5 `.venv`, Electron `45.5.0`, `electron-builder` `26.18.0`).

## 1. Screen Intelligence Latency (Wave 5)

| Operation | Engine / Path | Cold Latency | Warm Latency | Notes |
|---|---|---:|---:|---|
| UIA foreground interactive tree | In-process STA `comtypes` + `IUIAutomationCacheRequest` (`app/uia_map.py`) | 1364.6 ms | 134.8 ms | First run loads COM type library once; warm walk caps at `220 ms` / `512` nodes / `128` controls |
| Native Screen OCR | Windows WinRT `Windows.Media.Ocr` via persistent PowerShell host (`app/ocr_native.py`) | 4943.1 ms | 39.2 ms | First run initializes CLR + WinRT assemblies once; warm full-color OCR matches both light & dark (`rgb(20,20,25)`) UI without white-only binarization |
| Pre-LLM local follow-ups & shortcuts | Pure Python + Win32 ctypes (`app/quick_actions.py`) | < 5 ms | < 5 ms | Zero LLM round-trip for `show numbers`, `click <1..48>`, `scroll up/down`, 15s `"more"` / `"a little more"` volume/brightness/scroll follow-ups, and desktop hotkeys |

## 2. Waterfall Target Resolution Order (`app/vision.py`)

1. **Tier 1 (Zero Vision Tokens):** In-process Win32 UIA tree + fuzzy match (normalized box + `hwnd` + `runtimeId`) — verified via `uia_map.py`.
2. **Tier 2 (Zero Vision Tokens):** Multi-locale WinRT OCR (`en-US`, `hi-IN`, `es-ES`, `de-DE`, `fr-FR`, `ja-JP`, `nl-NL`) with Unicode character-bigram uniqueness scoring (`score >= 0.72`, uniqueness margin `>= 0.15`).
3. **Tier 3 (Grounded Fallback):** Cloud/Ollama VLM screenshot analysis enriched with compact `[UIA_HINTS]` element coordinates, falling back to Screen Guide pointer confirmation or `ControlGuard` when physical pointer confidence is insufficient.

## 3. Native Packaging & Binary Hardening (`desktop/electron-builder.yml` & `desktop/scripts/afterPack.mjs`)

- **Cross-OS Prebuild Stripping (`win-x64` build):**
  - `node_modules/uiohook-napi/prebuilds/darwin-*/**` and `linux-*/**` excluded (`354 KB` non-Windows prebuilds stripped; retained `win32-x64/uiohook-napi.node` at `173,056` bytes and `win32-arm64/uiohook-napi.node` at `172,032` bytes).
  - `node_modules/@koromix/koffi-darwin-*/**` and `linux-*/**` excluded (retained `koffi-win32-x64` at `1,302,623` bytes).
  - Packaged `app.asar`: `29,962,943` bytes (`28.57 MiB`).
- **Automated `afterPack` Verification (`desktop/dist/2.4.5/win-unpacked/KALKI.exe`):**
  - Security Fuses flipped via `@electron/fuses`: `RunAsNode=false`, `EnableNodeCliInspectArguments=false`, `EnableNodeOptionsEnvironmentVariable=false`, `EnableEmbeddedAsarIntegrityValidation=true`, `OnlyLoadAppFromAsar=true`.
  - Verified Win32 `.node` native addons present in `app.asar.unpacked` (`koffi.node`, `uiohook-napi.node`).
  - Verified zero leaked `.env` or `.venv` files inside `resources/`.
