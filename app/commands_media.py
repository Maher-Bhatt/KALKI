"""Music, WhatsApp and YouTube download quick commands, moved out of handle_local.

Spotify is used when it's connected. Otherwise music controls go to whatever is playing on
Windows. Replies say what really happened: opening a search page isn't "playing".

Each function returns (handled, reply) or None, because some replies come from an
approval, which already returns that pair.
"""

import re
import urllib.parse
from typing import Any, Callable, Dict, Optional, Tuple

import config

Reply = Optional[Tuple[bool, str]]


def get_youtube_play_url(query: str) -> str:
    """Find the top Shorts-free playable YouTube music URL for query."""
    clean = (query or "").strip() or "top hits music"
    try:
        import yt_resolver
        return yt_resolver.resolve_youtube_music_url(clean)
    except Exception:
        return f"https://www.youtube.com/results?search_query={urllib.parse.quote_plus(clean)}&sp=EgIQAQ%3D%3D"

_PAUSE = ("pause", "pause music", "pause song", "pause spotify", "pause the music", "pause audio", "hold the music")
_RESUME = ("resume", "resume music", "resume song", "play music", "play the music", "play some music", "play any music",
           "play a song", "play the song", "continue music", "continue the music", "play spotify",
           "keep playing", "start some music", "put some music on", "surprise me with music")
_AGAIN = ("play it again", "play it", "play that again")
_NEXT = ("next", "next song", "next track", "skip", "skip song", "forward track")
_PREVIOUS = ("previous", "previous song", "previous track", "last song", "go back song", "go back a song", "prev track", "back a track")
_NOW = ("what's playing", "what is playing", "current song", "now playing", "what song is this")
_SHUFFLE = ("shuffle", "shuffle on", "turn shuffle on")
_GENERIC = ("music", "song", "songs", "track", "tracks", "playlist", "spotify", "something")
_OPEN_APPLE = re.compile(r"^(?:open|start|use|launch)\s+apple\s+music$|^apple\s+music$")
_PLAY_ON_APPLE = re.compile(r"^play\s+(.+?)\s+on\s+apple(?:\s+music)?$")
_CONTACTS = ("list contacts", "list my contacts", "show contacts", "show my contacts", "my contacts")


_POLITE = re.compile(r"^(?:(?:hey|ok|okay|hi)\s+)?(?:kalki[\s,]+)?(?:please\s+|can you\s+|could you\s+|would you\s+)*|"
                     r"(?:\s+(?:please|for me|now|right now|na|yaar|plz))+$")
_SONG = r"(?:music|song|track|songs|audio|playback|gaana|gana|it|this)"
# Natural phrasings (English, Hinglish, Hindi) -> the canonical command music_command knows.
_INTENTS = (
    ("pause", re.compile(rf"^(?:pause|hold)(?:\s+(?:the|this|my))?(?:\s+{_SONG})?$|"
                         r"^stop(?:\s+(?:the|this|my))?\s+(?:music|song|track|songs|audio|gaana|gana|playback)$|"
                         r"^(?:gaana|gana|music|song|playback)\s+(?:pause|band|roko|ruko|rok)(?:\s+(?:karo|kar do|kar de|do|de))?$|^(?:music\s+)?band\s+karo$|"
                         r"^गाना\s+(?:बंद|रोको|रोक)(?:\s+(?:करो|कर दो|दो))?$")),
    ("resume", re.compile(rf"^(?:resume|continue|unpause|keep)(?:\s+(?:the|my))?(?:\s+(?:playing|{_SONG}))?$|^play$|"
                          r"^(?:start\s+some\s+music|put\s+some\s+music\s+on|surprise\s+me\s+with\s+music)$|"
                          r"^(?:gaana|gana|music|song)\s+(?:resume|continue|chalu|chalao|bajao|chala do|baja do|play|start)(?:\s+(?:karo|kar do|do))?$|"
                          r"^(?:chalao|chala\s*do|bajao)\s+(?:wapas|phir\s*se|again)$|"
                          r"^गाना\s+(?:चलाओ|बजाओ|चला दो|बजा दो)$")),
    ("next", re.compile(rf"^(?:next|skip|forward)(?:\s+(?:one|this|the|this one))?(?:\s+{_SONG})?$|"
                        r"^(?:play|go to)\s+(?:the\s+)?next(?:\s+(?:one|song|track))?$|"
                        r"^(?:next|agla|agla wala)\s+(?:gaana|gana|song|track)(?:\s+(?:chalao|bajao|lagao))?$|"
                        r"^(?:gaana|gana|music|song|track)\s+(?:skip|next)(?:\s+(?:karo|kar do|do))?$|"
                        r"^अगला\s+गाना(?:\s+(?:चलाओ|बजाओ|लगाओ))?$")),
    ("previous", re.compile(r"^(?:previous|prev)(?:\s+(?:one|song|track))?$|^(?:go\s+)?back\s+(?:a\s+|one\s+)?(?:song|track)$|"
                            r"^(?:play|go to)\s+(?:the\s+)?(?:previous|last)(?:\s+(?:one|song|track))?$|"
                            r"^(?:pichla|pichhla|pichla wala|pehle wala|previous)\s+(?:gaana|gana|song|track)(?:\s+(?:chalao|bajao|lagao))?$|"
                            r"^पिछला\s+गाना(?:\s+(?:चलाओ|बजाओ|लगाओ))?$")),
    ("what's playing", re.compile(r"^(?:what|which)(?:'s| is)?\s+(?:song|track|music)\s+(?:is\s+)?(?:this|playing|on)(?:\s+now)?$|"
                                  r"^what(?:'s| is)\s+(?:this\s+)?(?:song|playing)(?:\s+now)?$|^song name$|"
                                  r"^(?:ye\s+)?(?:kaunsa|konsa|kaun sa)\s+(?:gaana|gana|song)\s+(?:hai|chal raha hai)$|^ये\s+कौन\s*सा\s+गाना\s+है$")),
    ("shuffle", re.compile(r"^shuffle(?:\s+(?:my|the))?(?:\s+(?:music|songs|playlist))?$")),
    ("play similar", re.compile(r"^(?:play\s+)?(?:something|more|songs?|music)\s+(?:like|similar to)\s+(?:this|that|this one|this song|the current song)$|"
                                r"^play\s+(?:something\s+)?similar(?:\s+(?:songs?|music))?$|^more\s+(?:of\s+)?(?:this|songs like this)$|"
                                r"^(?:iske|is|isi)\s+(?:jaisa|jaise|tarah ka|tarah ke)\s+(?:aur\s+)?(?:gaana|gaane|gana|gane|song|songs)(?:\s+(?:chalao|bajao|lagao|sunao))?$|"
                                r"^(?:aise|aisa)\s+(?:aur\s+)?(?:gaane|gaana|songs)(?:\s+(?:chalao|bajao|lagao|sunao))?$|"
                                r"^(?:इसके|इस)\s+जैसे?\s+(?:और\s+)?गाने?(?:\s+(?:चलाओ|बजाओ|लगाओ|सुनाओ))?$")),
)
_VOLUME_STEPS = (
    (+10, re.compile(
        r"^(?:volume\s+up|turn\s+(?:it|the volume|the music|the sound|music|volume|sound|audio)\s+up|"
        r"turn\s+up\s+(?:the\s+)?(?:volume|sound|audio|music)|"
        r"(?:make\s+it\s+|volume\s+)?louder|volume\s+higher|turn\s+volume\s+higher|more\s+volume|crank\s+it\s+up|"
        r"(?:increase|raise|pump\s+up|boost|up)(?:\s+the)?\s+(?:volume|sound|audio)|"
        r"(?:awaaz|awaz|volume)\s+(?:badhao|tez karo|badha do|zyada karo)|आवाज़?\s+बढ़ाओ)$"
    )),
    (-10, re.compile(
        r"^(?:volume\s+down|turn\s+(?:it|the volume|the music|the sound|music|volume|sound|audio)\s+down|"
        r"turn\s+down\s+(?:the\s+)?(?:volume|sound|audio|music)|"
        r"(?:make\s+it\s+|volume\s+)?(?:quieter|softer)|volume\s+lower|turn\s+volume\s+lower|less\s+volume|"
        r"(?:decrease|lower|reduce|drop|down)(?:\s+the)?\s+(?:volume|sound|audio)|"
        r"(?:awaaz|awaz|volume)\s+(?:kam karo|dheere karo|dhire karo|ghatao|kam kar do)|आवाज़?\s+(?:कम|धीमी)\s+करो)$"
    )),
)


def _clean_phrase(t: str) -> str:
    s = re.sub(r"[.!?]+$", "", str(t or "").strip().lower())
    for _ in range(2):
        s = _POLITE.sub("", s).strip()
    return re.sub(r"\s+", " ", s)


def canonical_music(t: str) -> Optional[str]:
    """'skip this song please' -> 'next', 'gaana band karo' -> 'pause'; None if it isn't a control."""
    s = _clean_phrase(t)
    for name, rx in _INTENTS:
        if rx.match(s):
            return name
    return None


def volume_step(t: str) -> Optional[int]:
    """+10 for 'turn it up' / 'awaaz badhao', -10 for 'quieter' / 'आवाज़ कम करो'."""
    s = _clean_phrase(t)
    for step, rx in _VOLUME_STEPS:
        if rx.match(s):
            return step
    return None


def _strip_music_fillers(raw_q: str) -> str:
    cleaned = str(raw_q or "").strip()
    while True:
        nxt = re.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", cleaned, flags=re.IGNORECASE).strip()
        if nxt == cleaned:
            break
        cleaned = nxt
    return cleaned


def _pick_taste_query(default: str = "upbeat music") -> str:
    try:
        import music_taste
        picked = music_taste.pick_generic_query()
        if picked:
            return picked
    except (ImportError, OSError, ValueError, RuntimeError) as exc:
        import logging
        logging.getLogger(__name__).debug("music_taste pick skipped: %s", exc)
    return default


def _done(sentence: str) -> str:
    title = str(getattr(config, "OWNER_TITLE", "") or "").strip()
    return f"{sentence[:-1]}, {title}." if title and sentence.endswith(".") else sentence


# "play X on youtube", "play X in apple music please", "X spotify pe bajao" (after normalising):
# a named service always wins over the default music app and over KALKI Music.
_SERVICES = (
    ("youtube", r"youtube\s+music|youtube|you\s+tube|yt\s+music|yt"),
    ("spotify", r"spotify"),
    ("apple", r"apple\s+music|apple|itunes"),
    ("kalki", r"kalki\s+music|kalki|the\s+app"),
)
_TARGET = re.compile(r"^play\s+(.+?)\s+(?:on|in|using|with|via|from|through|pe|par)\s+(?:the\s+|my\s+)?(" +
                     "|".join(rx for _, rx in _SERVICES) + r")(?:\s+app)?$")
_ANY_SERVICE = "|".join(rx for _, rx in _SERVICES)
_TARGET_FIRST = re.compile(r"^(?:on|in|open)\s+(" + _ANY_SERVICE + r")(?:\s+app)?\s*,?\s+play\s+(.+)$"
                           r"|^play\s+(" + _ANY_SERVICE + r")\s+(?:pe|par|mein|me|on)\s+(.+)$")
# Hinglish after normalising: "her apple music pe bajao" -> "play her apple music pe".
_TARGET_LAST = re.compile(r"^play\s+(.+?)\s+(" + _ANY_SERVICE + r")\s+(?:pe|par|mein|me|on)$")


def play_target(t: str) -> Optional[Tuple[str, str]]:
    """('youtube', 'her') for 'play her on youtube please'; None when no service is named."""
    s = _clean_phrase(t)
    m = _TARGET.match(s)
    name, query = (m.group(2), m.group(1)) if m else (None, None)
    if not m:
        m = _TARGET_FIRST.match(s)
        if m:
            name, query = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        else:
            m = _TARGET_LAST.match(s)
            if not m:
                return None
            name, query = m.group(2), m.group(1)
    for service, rx in _SERVICES:
        if re.fullmatch(rx, name):
            return service, query.strip()
    return None


def open_spotify_search(query: str) -> bool:
    """Open the Spotify app on a search for query (spotify: link); False if the app isn't there."""
    try:
        import os
        if hasattr(os, "startfile"):
            os.startfile("spotify:search:" + urllib.parse.quote(query))
            return True
    except OSError:
        pass
    return False


def _play_on(service: str, query: str, deps: Dict[str, Any], linked: bool) -> Tuple[bool, str]:
    plain = _strip_music_fillers(query)
    generic = not plain or plain in _GENERIC
    if service == "youtube":
        q = _pick_taste_query("top hits music") if generic else plain
        url = get_youtube_play_url(q)
        deps["open_url"](url)
        if "/watch" not in url:
            return True, f"Opened a YouTube search for '{q}'. Pick a video to play it."
        return True, _done(f"Playing {q} on YouTube." if not generic else "Playing music on YouTube.")
    if service == "spotify":
        spotify = deps["spotify"]
        if linked or spotify.is_configured():
            return True, spotify.play() if generic else spotify.play(query)
        if generic:
            deps["open_url"]("spotify:") if not open_spotify_search("") else None
            return True, "Opened Spotify. Connect Spotify in Settings > Music so I can press play for you."
        if not open_spotify_search(plain):
            deps["open_url"]("https://open.spotify.com/search/" + urllib.parse.quote(plain))
        return True, f"Opened Spotify on '{plain}'. Pick the song to play it. Connect Spotify in Settings > Music and I'll play songs directly."
    if service == "apple":
        if "apple_music" not in deps:
            deps["open_url"]("https://music.apple.com/search?term=" + urllib.parse.quote(plain))
            return True, f"Opened an Apple Music search for '{plain}'."
        return True, deps["apple_music"](None if generic else plain)
    if "play_builtin" in deps:
        tr = deps["play_builtin"](query=_pick_taste_query("upbeat music") if generic else plain)
        return True, f"Playing {tr['title']} ({tr['artist']}) in KALKI Music."
    return True, "KALKI Music isn't available right now."


def music_command(t: str, deps: Dict[str, Any]) -> Reply:
    """deps: spotify, media, open_url, set_volume, open_apple_music, and optionally
    music_app() -> "spotify" | "apple_music" | "youtube" (which app plays music) and
    apple_music(query) -> reply (opens Apple Music and starts it, or searches it)."""
    spotify, media, open_url = deps["spotify"], deps["media"], deps["open_url"]
    app = deps.get("music_app", lambda: "spotify" if spotify.is_configured() else "youtube")()
    linked = app == "spotify"
    apple = app == "apple_music" and "apple_music" in deps

    t = canonical_music(t) or t

    def windows(action: Callable[[], str], failed: str) -> Tuple[bool, str]:
        try:
            return True, _done(action())
        except Exception as exc:
            return True, f"{failed} ({exc})"

    if t in _PAUSE:
        return (True, spotify.pause()) if linked else windows(media.pause, "I couldn't pause the music")
    if _OPEN_APPLE.match(t):
        deps["open_apple_music"]()
        return True, _done("Opening Apple Music.")
    named = play_target(t)
    if named:
        return _play_on(named[0], named[1], deps, linked)
    if t in _RESUME:
        if linked:
            return True, spotify.play()
        playing = (media.now_playing_json() or {}) if hasattr(media, "now_playing_json") else {}
        if playing.get("title") and playing.get("title") not in ("Unknown", "Nothing playing"):
            return windows(media.play, "I couldn't resume the music")
        if apple:
            reply = deps["apple_music"](None)
            if "play_builtin" in deps and ("didn't start" in str(reply).lower() or "press play there" in str(reply).lower()):
                tr = deps["play_builtin"](query=_pick_taste_query("upbeat music"))
                return True, f"Apple Music didn't auto-play, so I started {tr['title']} in KALKI Music."
            return True, reply
        if "play_builtin" in deps:
            tr = deps["play_builtin"](query=_pick_taste_query("upbeat music"))
            return True, f"Playing {tr['title']} ({tr['artist']}) in KALKI Music."
        open_url("https://music.youtube.com")
        return True, "Nothing was playing, so I opened YouTube Music."
    if t in _AGAIN:
        return (True, spotify.retry()) if linked else windows(media.play, "I couldn't play the music")
    if t in _NEXT:
        return (True, spotify.next_track()) if linked else windows(media.next_track, "I couldn't skip the track")
    if t in _PREVIOUS:
        return (True, spotify.prev_track()) if linked else windows(media.prev_track, "I couldn't go back a track")
    if t in _NOW:
        return (True, spotify.now_playing()) if linked else (True, f"Now playing: {media.now_playing()}.")
    if t == "play similar":
        playing = (media.now_playing_json() or {}) if hasattr(media, "now_playing_json") else {}
        title = str(playing.get("title") or "").strip()
        artist = str(playing.get("artist") or "").strip()
        if not title or title in ("Unknown", "Nothing playing"):
            return True, "Nothing is playing, so I don't know what to match. Play a song first, then ask again."
        seed = artist or title
        handled, reply = music_command(f"play {seed}", deps) or (True, "")
        return True, f"More like {title}: {reply}"
    if t in _SHUFFLE:
        return (True, spotify.shuffle_on()) if linked else (True, "Shuffle needs Spotify connected in Settings.")

    m = re.match(r"^(?:spotify|music)\s+volume\s+(\d+)$", t)
    if m:
        level = max(0, min(100, int(m.group(1))))
        if linked:
            return True, spotify.set_volume(level)
        return True, f"Volume set to {level}%." if deps["set_volume"](level) else "I couldn't change the volume."

    m = re.match(r"^(?:play|put\s+on|listen\s+to|start\s+playing)\s+(.+?)$", t)
    if m:
        query = m.group(1).strip()
        target = ""
        plain = _strip_music_fillers(query)
        is_generic = not plain or plain in _GENERIC
        is_lofi = plain.replace("-", "").replace(" ", "") == "lofi"

        if not target.startswith("youtube"):
            if linked:
                if is_generic:
                    return True, spotify.play()
                if is_lofi:
                    return True, spotify.play_lofi()
                return True, spotify.play(query)
            if apple and target != "spotify":
                reply = deps["apple_music"](None if is_generic else query)
                if "play_builtin" in deps and ("didn't start" in str(reply).lower() or "press play there" in str(reply).lower() or "couldn't" in str(reply).lower()):
                    fallback_q = _pick_taste_query("upbeat music") if is_generic else query
                    tr = deps["play_builtin"](query=fallback_q)
                    return True, f"Apple Music didn't start playback, so I'm playing {tr['title']} in KALKI Music."
                return True, reply

        if "play_builtin" in deps:
            builtin_q = "lofi focus" if is_lofi else (_pick_taste_query("upbeat music") if is_generic else (plain or query))
            tr = deps["play_builtin"](query=builtin_q)
            return True, f"Playing {tr['title']} ({tr['artist']}) in KALKI Music."
        if is_generic or is_lofi:
            play_q = "lofi hip hop chill beats" if is_lofi else _pick_taste_query("top hits music playlist")
            url = get_youtube_play_url(play_q)
            open_url(url)
            return True, "Opened YouTube to play music. Connect Spotify in Settings to play songs directly."
        play_q = plain or query
        url = get_youtube_play_url(play_q)
        open_url(url)
        if "youtube.com/results?" in url:
            return True, f"Opened a YouTube search for '{play_q}'. Pick a video to play it."
        return True, f"Opened a YouTube video for '{play_q}'."
    return None


def whatsapp_command(t: str, raw: str, whatsapp, queue: Callable[[str, Callable[[], Any]], Any]) -> Reply:
    m = re.match(r"^(?:send\s+(?:a\s+)?(?:whatsapp|message|whats\s*app)\s+to\s+|whatsapp\s+|message\s+)"
                 r"([^,]+?)\s+(?:saying|that|to say)\s+(.+)$", t)
    if m:
        name = m.group(1).strip()
        lowered = m.group(2).strip()
        start = t.find(lowered)
        body = raw[start:start + len(lowered)] if start >= 0 else lowered

        def send():
            result = whatsapp.send_message(name, body)
            if result.get("ok"):
                return True, _done(f"WhatsApp sent to {name}.")
            return True, f"WhatsApp didn't send: {result.get('error')}"
        return queue(f"Send this WhatsApp message to {name}: {body}", send)

    m = re.match(r"^add\s+contact\s+(\S+)\s+(?:phone|number)?\s*(\+?\d[\d\s\-]+)$", t)
    if m:
        name, phone = m.group(1), re.sub(r"[\s\-]", "", m.group(2))
        whatsapp.add_contact(name, phone)
        return True, f"Contact {name} saved."
    if t in _CONTACTS:
        contacts = whatsapp.list_contacts()
        if not contacts:
            return True, "No contacts yet."
        return True, f"{len(contacts)} contacts: " + ", ".join(contacts.keys())
    return None


def youtube_command(t: str, raw: str, ytdl, speak: Callable[[str], Any]) -> Reply:
    m = re.search(r"download\s+(?:this\s+)?(?:youtube\s+)?(?:video|audio|song|track)(?:\s+from)?\s+(\S+)", raw, re.IGNORECASE)
    if not m:
        return None
    audio_only = any(w in t for w in ("audio", "song", "music", "mp3"))
    speak("Downloading. This may take a moment.")
    result = ytdl.download(m.group(1).strip(), audio_only=audio_only)
    if result.get("ok"):
        where = result.get("path") or result.get("file") or "your Downloads folder"
        return True, _done(f"Download complete. Saved to {where}.")
    return True, f"The download didn't work: {result.get('error', 'unknown error')}"
