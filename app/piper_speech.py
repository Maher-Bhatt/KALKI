"""Optional local neural speech; synthesis never downloads or sends text anywhere."""
import io
import threading
import wave
from pathlib import Path

_lock = threading.Lock()
_cached_path = None
_cached_voice = None
DEFAULT_MODEL_DIR = Path(__file__).resolve().parent / "models" / "piper"


def synthesize(text, language="en-IN", model_dir=""):
    global _cached_path, _cached_voice
    directory = Path(model_dir).expanduser() if model_dir else DEFAULT_MODEL_DIR
    language = str(language).replace("-", "_")
    family = language.split("_")[0].lower()
    # A model is language-specific. Never feed unsupported text to an English voice.
    candidates = sorted(directory.glob(f"{family}_*-*.onnx")) if family.isalpha() else []
    candidates.sort(key=lambda path: not path.name.startswith(language + "-"))
    if not candidates:
        raise RuntimeError(f"No Piper voice installed for {language}. Download a matching voice into {directory}.")
    model = candidates[0]
    if not model.with_suffix(".onnx.json").is_file():
        raise RuntimeError("Piper voice configuration (.onnx.json) is missing")
    try:
        from piper import PiperVoice
    except ImportError as exc:
        raise RuntimeError("Piper runtime is not installed. Install app/requirements-piper.txt in the sidecar Python environment.") from exc
    with _lock:
        # One cached model bounds memory when switching languages.
        if _cached_path != str(model):
            _cached_voice = None
            _cached_path = None
            _cached_voice = PiperVoice.load(str(model), use_cuda=False)
            _cached_path = str(model)
        output = io.BytesIO()
        with wave.open(output, "wb") as wav:
            _cached_voice.synthesize_wav(text, wav)
        return output.getvalue(), "audio/wav", "piper"
