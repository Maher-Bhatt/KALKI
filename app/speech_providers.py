"""Explicit opt-in cloud speech. Credentials stay in the Python service."""
import json
import urllib.request


def synthesize(provider, text, key, timeout=30):
    if not key or str(key).startswith("PASTE_"):
        raise ValueError(f"Configure the {provider} API key in Settings before using this voice engine")
    if provider == "elevenlabs":
        url = "https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128"
        headers = {"xi-api-key": key}
        body = {"text": text, "model_id": "eleven_multilingual_v2"}
    elif provider == "openai":
        url = "https://api.openai.com/v1/audio/speech"
        headers = {"Authorization": f"Bearer {key}"}
        body = {"input": text, "model": "gpt-4o-mini-tts", "voice": "marin", "response_format": "mp3"}
    else:
        raise ValueError("Unsupported cloud speech provider")
    headers.update({"Content-Type": "application/json", "Accept": "audio/mpeg"})
    request = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
    with urllib.request.urlopen(request, timeout=timeout) as response:
        # Bound memory even if an upstream response is unexpectedly large.
        audio = response.read(20 * 1024 * 1024 + 1)
        content_type = response.headers.get("Content-Type", "").split(";")[0].lower()
    if not audio or len(audio) > 20 * 1024 * 1024 or content_type not in ("audio/mpeg", "audio/mp3", "application/octet-stream"):
        raise RuntimeError(f"{provider} returned an invalid speech response")
    return audio, "audio/mpeg", provider
