"""Music, WhatsApp and YouTube download quick commands."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Before anything from the app: a throwaway profile.


import re
import sys
import unittest
from pathlib import Path
from unittest import mock

APP = Path(__file__).resolve().parent.parent / "app"
sys.path.insert(0, str(APP))

import server  # noqa: E402
import commands_media as cm  # noqa: E402
import media_mod  # noqa: E402


def deps(linked=False, playing="Nothing playing"):
    spotify = mock.Mock()
    spotify.is_configured.return_value = linked
    for name in ("pause", "play", "retry", "next_track", "prev_track", "now_playing", "shuffle_on", "set_volume", "play_lofi"):
        getattr(spotify, name).return_value = f"spotify {name}"
    media = mock.Mock(spec=["pause", "play", "next_track", "prev_track", "now_playing", "now_playing_json"])
    media.pause.return_value = "Paused."
    media.play.return_value = "Played."
    media.next_track.return_value = "Skipped to next track."
    media.prev_track.return_value = "Skipped to previous track."
    media.now_playing.return_value = playing
    media.now_playing_json.return_value = {"title": playing}
    return {"spotify": spotify, "media": media, "open_url": mock.Mock(), "set_volume": mock.Mock(return_value=True),
            "open_apple_music": mock.Mock()}


class Music(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(cm.config, "OWNER_TITLE", "", create=True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_every_media_function_used_exists(self):
        source = (APP / "commands_media.py").read_text(encoding="utf-8")
        for name in set(re.findall(r"media\.(\w+)", source)):
            self.assertTrue(hasattr(media_mod, name), f"media_mod.{name} doesn't exist")

    def test_without_spotify_controls_reach_windows(self):
        d = deps()
        self.assertEqual(cm.music_command("pause", d), (True, "Paused."))
        self.assertEqual(cm.music_command("next", d), (True, "Skipped to next track."))
        self.assertEqual(cm.music_command("previous song", d), (True, "Skipped to previous track."))
        d["media"].pause.assert_called_once()

    def test_a_failure_is_reported_not_hidden(self):
        d = deps()
        d["media"].pause.side_effect = OSError("no media session")
        handled, reply = cm.music_command("pause", d)
        self.assertIn("couldn't pause", reply)

    def test_with_spotify_it_uses_spotify(self):
        d = deps(linked=True)
        self.assertEqual(cm.music_command("play lo-fi", d), (True, "spotify play_lofi"))
        self.assertEqual(cm.music_command("play daft punk", d)[1], "spotify play")
        d["spotify"].play.assert_called_with("daft punk")

    def test_opening_a_page_is_not_called_playing(self):
        d = deps()
        result = "https://www.youtube.com/results?search_query=daft+punk"
        with mock.patch.object(cm, "get_youtube_play_url", return_value=result) as resolve:
            reply = cm.music_command("play daft punk", d)[1]
        resolve.assert_called_once_with("daft punk")
        d["open_url"].assert_called_once_with(result)
        self.assertIn("Opened a YouTube search", reply)
        self.assertIn("music.youtube.com", cm.music_command("resume", d)[1] + str(d["open_url"].call_args))

    def test_resume_plays_what_was_paused(self):
        d = deps(playing="Song A")
        self.assertEqual(cm.music_command("resume", d), (True, "Played."))
        d["open_url"].assert_not_called()

    def test_shuffle_without_spotify_says_so(self):
        self.assertIn("needs Spotify", cm.music_command("shuffle", deps())[1])

    def test_volume_without_spotify_gives_a_reply(self):
        d = deps()
        self.assertEqual(cm.music_command("music volume 60", d), (True, "Volume set to 60%."))
        d["set_volume"].return_value = False
        self.assertEqual(cm.music_command("music volume 60", d), (True, "I couldn't change the volume."))

    def test_retry_is_not_music(self):
        for text in ("retry", "try again", "again", "retry that"):
            self.assertIsNone(cm.music_command(text, deps()), text)

    def test_apple_music_only_when_asked(self):
        d = deps()
        self.assertIsNone(cm.music_command("how much is apple music a month", d))
        self.assertEqual(cm.music_command("open apple music", d)[0], True)
        d["open_apple_music"].assert_called_once()


class WhatsAppAndDownloads(unittest.TestCase):
    def test_whatsapp_waits_for_approval_with_the_exact_message(self):
        queued = {}
        result = cm.whatsapp_command("send whatsapp to mom saying see you at 5", "send whatsapp to Mom saying See you at 5",
                                     mock.Mock(), lambda text, fn: queued.setdefault("text", text) and (True, "waiting"))
        self.assertEqual(result, (True, "waiting"))
        self.assertIn("See you at 5", queued["text"])

    def test_contacts(self):
        wa = mock.Mock()
        wa.list_contacts.return_value = {"mom": "+91"}
        self.assertEqual(cm.whatsapp_command("my contacts", "my contacts", wa, None), (True, "1 contacts: mom"))

    def test_download_says_where_it_saved(self):
        yt = mock.Mock()
        yt.download.return_value = {"ok": True, "path": "C:/Downloads/song.mp3"}
        reply = cm.youtube_command("download song from https://youtu.be/x", "download song from https://youtu.be/x", yt, lambda s: None)
        self.assertIn("C:/Downloads/song.mp3", reply[1])
        yt.download.assert_called_with("https://youtu.be/x", audio_only=True)


class Routing(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(cm.config, "OWNER_TITLE", "", create=True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_handle_local_routes_music(self):
        with mock.patch.object(server.spotify_mod, "is_configured", return_value=False), \
                mock.patch.object(server.media_mod, "pause", return_value="Paused."):
            self.assertEqual(server.handle_local("pause"), (True, "Paused."))


if __name__ == "__main__":
    unittest.main()


class PlaybackReliabilityTests(unittest.TestCase):
    def test_invalid_commands_do_not_change_volume_or_toggle_music(self):
        import tool_dispatch
        with mock.patch("server.set_volume") as volume, mock.patch("server.set_brightness") as brightness, \
                mock.patch("tool_dispatch.ctypes") as keys:
            for action, target in (("media_control", "phone"), ("volume_set", "-2"),
                                   ("brightness_set", "20 to 75"), ("volume_set", ""), ("brightness_set", "105%")):
                text = tool_dispatch._run_tool_call("system_control", {"action": action, "target": target})
                self.assertTrue(tool_dispatch.tool_result_failed(text), text)
            keys.windll.user32.keybd_event.assert_not_called()
            volume.assert_not_called()
            brightness.assert_not_called()

    def test_pause_does_not_resume_or_double_toggle(self):
        import tool_dispatch
        session = mock.Mock()
        session.get_playback_info.return_value.playback_status = 5
        session.try_pause_async = mock.AsyncMock(return_value=False)
        with mock.patch.object(media_mod, "_winrt_available", True), \
                mock.patch.object(media_mod, "_get_manager", new=mock.AsyncMock(return_value=True)), \
                mock.patch.object(media_mod, "_select_best_session", return_value=session), \
                mock.patch.object(media_mod, "_press_key") as key:
            self.assertEqual(media_mod.pause(), "Paused.")
            session.try_pause_async.assert_not_called()
            session.get_playback_info.return_value.playback_status = 4
            text = tool_dispatch._run_tool_call("system_control", {"action": "media_control", "target": "pause"})
            self.assertTrue(tool_dispatch.tool_result_failed(text), text)
            session.try_pause_async.assert_awaited_once()
            key.assert_not_called()

    def test_artwork_memory_bound_and_retry_after_offline(self):
        with mock.patch.object(media_mod, "_art_cache", {}), mock.patch.object(media_mod, "_ART_CACHE_LIMIT", 2), \
                mock.patch.object(media_mod.urllib.request, "urlopen", side_effect=OSError("offline")) as fetch, \
                mock.patch.object(media_mod.time, "monotonic", return_value=10) as clock:
            for title in ("one", "two", "three", "three"):
                media_mod._fetch_online_artwork(title)
            self.assertEqual(fetch.call_count, 3)
            self.assertEqual(len(media_mod._art_cache), 2)
            clock.return_value = 75
            media_mod._fetch_online_artwork("three")
            self.assertEqual(fetch.call_count, 4)
