"""Basic validity checks for uncompressed local speech, independent of playback."""
import io
import wave


def validate_pcm(samples: bytes, channels: int, width: int) -> None:
    if channels <= 0 or width not in (1, 2, 3, 4) or not samples or len(samples) % (channels * width):
        raise ValueError("Empty or incomplete speech frames.")
    # WAV stores 8-bit PCM unsigned, and wider integer samples signed.
    silence = b"\x80" if width == 1 else b"\x00"
    if samples.count(silence) == len(samples):
        raise ValueError("Speech contained only silence.")


def validate_wav(audio: bytes) -> None:
    with wave.open(io.BytesIO(audio), "rb") as stream:
        frames = stream.getnframes()
        channels, width = stream.getnchannels(), stream.getsampwidth()
        samples = stream.readframes(frames)
        if len(samples) != frames * channels * width:
            raise ValueError("Truncated speech data.")
        validate_pcm(samples, channels, width)
