"""Optional local neural speech; synthesis never downloads or sends text anywhere."""
from collections import OrderedDict
import io
import threading
import wave
from pathlib import Path

_lock = threading.Lock()
_cached_revision = None
_cached_voice = None
_WAV_CACHE: OrderedDict[tuple[str, str], bytes] = OrderedDict()
_WAV_CACHE_MAX_ENTRIES = 32
_WAV_CACHE_MAX_CHARS = 96
DEFAULT_MODEL_DIR = Path(__file__).resolve().parent / "models" / "piper"


def clear_wav_cache() -> None:
    """Drop in-memory synthesized Piper WAV cache entries cleanly."""
    with _lock:
        _WAV_CACHE.clear()


def _revision(path: Path):
    stat = path.stat()
    return stat.st_ino, stat.st_size, stat.st_mtime_ns


def _render(voice_type, model: Path, text: str):
    global _cached_revision, _cached_voice
    # Replacing either file in place invalidates both the loaded voice and short replies.
    revision = (model.absolute(), _revision(model), _revision(model.with_suffix(".onnx.json")))
    if _cached_revision != revision:
        _cached_voice = None
        _cached_revision = None
        _WAV_CACHE.clear()
        _cached_voice = voice_type.load(str(model), use_cuda=False)
        _cached_revision = revision
    cache_key = (str(model), str(text))
    can_cache = isinstance(text, str) and 0 < len(text) <= _WAV_CACHE_MAX_CHARS
    if can_cache and cache_key in _WAV_CACHE:
        _WAV_CACHE.move_to_end(cache_key)
        return _WAV_CACHE[cache_key]

    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        _cached_voice.synthesize_wav(text, wav)
        if not wav.getnframes():
            raise ValueError("Piper returned no audio frames.")
    wav_bytes = output.getvalue()
    if can_cache:
        _WAV_CACHE[cache_key] = wav_bytes
        if len(_WAV_CACHE) > _WAV_CACHE_MAX_ENTRIES:
            _WAV_CACHE.popitem(last=False)
    return wav_bytes


def synthesize(text, language="en-IN", model_dir="", *, voice_home=""):
    directories = [Path(model_dir).expanduser()] if model_dir else [DEFAULT_MODEL_DIR]
    if voice_home and not model_dir:
        directories.insert(0, Path(voice_home))
    language = str(language).replace("-", "_")
    # Romanised Hinglish uses Latin letters, so route it to English Piper models (en_IN / en_US).
    if language.lower() == "hi_latn":
        language = "en_IN"
    family = language.split("_")[0].lower()
    # A model is language-specific. Never feed unsupported text to an English voice.
    models = []
    if family.isalpha():
        for directory in directories:
            candidates = sorted(directory.glob(f"{family}_*-*.onnx"))
            candidates.sort(key=lambda path: not path.name.lower().startswith(language.lower() + "-"))
            models.extend(path for path in candidates if path.is_file() and path.with_suffix(".onnx.json").is_file())
    if not models:
        raise RuntimeError(f"No Piper voice installed for {language}. Install a matching .onnx and .onnx.json into {directories[0]}.")
    try:
        from piper import PiperVoice
    except ImportError as exc:
        raise RuntimeError("Piper runtime is not installed. Install app/requirements-piper.txt in the sidecar Python environment.") from exc
    with _lock:
        for model in models:
            try:
                return _render(PiperVoice, model, text), "audio/wav", "piper"
            except Exception as exc:
                # Piper config, ONNX and WAV errors use unrelated exception types.
                # Keep trying same-language packs before the OS speech fallback.
                last_error = exc
        raise RuntimeError(f"No working Piper voice for {language}.") from last_error
