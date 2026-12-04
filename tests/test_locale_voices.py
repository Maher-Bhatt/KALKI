"""Every KALKI language speaks with a native voice of the same gender as the main voice."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import tempfile
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import locale_voices
import pytest
import server


@pytest.fixture(autouse=True)
def _fresh_store():
    with tempfile.TemporaryDirectory() as d:
        locale_voices.configure(d)
        yield
    locale_voices.configure(server.DATA_DIR)


@pytest.mark.parametrize("lang,base,expected", [
    ("de-DE", "en-US-AndrewNeural", "de-DE-ChristophNeural"),
    ("de-DE", "en-US-AvaMultilingualNeural", "de-DE-TanjaNeural"),
    ("fr-FR", "en-US-EmmaMultilingualNeural", "fr-FR-YvetteNeural"),
    ("es-ES", "en-US-BrianMultilingualNeural", "es-ES-AlvaroNeural"),
    ("ja-JP", "en-US-AriaNeural", "ja-JP-NanamiNeural"),
    ("hi-IN", "en-US-SteffanNeural", "hi-IN-MadhurNeural"),
    ("nl-NL", "en-US-AndrewNeural", "nl-NL-MaartenNeural"),
    ("hi-Latn", "en-US-AndrewNeural", "en-US-BrianMultilingualNeural"),
    ("en-US", "en-US-AriaNeural", "en-US-AriaNeural"),
])
def test_same_gender_native_voice(lang, base, expected):
    assert locale_voices.voice_for(lang, base) == expected


def test_every_language_has_both_genders_or_is_english():
    for key, voices in locale_voices.NATIVE_VOICES.items():
        genders = {g for _v, _n, g, _note in voices}
        assert genders == {"m", "f"} or key.startswith("en-"), key


def test_pick_is_remembered_per_language_and_validated():
    locale_voices.choose("de-DE", "de-DE-TanjaNeural")
    assert locale_voices.voice_for("de-DE", "en-US-AndrewNeural") == "de-DE-TanjaNeural"
    assert locale_voices.voice_for("fr-FR", "en-US-AndrewNeural") == "fr-FR-YvesNeural"
    with pytest.raises(ValueError):
        locale_voices.choose("de-DE", "fr-FR-YvesNeural")
    locale_voices.choose("de-DE", "")
    assert locale_voices.voice_for("de-DE", "en-US-AndrewNeural") == "de-DE-ChristophNeural"


@pytest.mark.parametrize("lang,text,expected", [
    ("de-DE", "Guten Morgen, wie geht's?", "de-DE-TanjaNeural"),
    ("hi-IN", "नमस्ते दोस्त", "hi-IN-SwaraNeural"),
    ("ja-JP", "こんにちは", "ja-JP-NanamiNeural"),
])
def test_speech_path_uses_native_voice(lang, text, expected):
    with mock.patch.object(server.config, "STT_LANGUAGE", lang, create=True):
        assert server._select_speech_voice(text, "en-US-EmmaNeural") == expected
