"""Tests for Shorts-free YouTube resolver, offline music library, taste engine, DB v9, and media integration."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import json  # noqa: E402
import hashlib  # noqa: E402
import os  # noqa: E402
import sys  # noqa: E402
import tempfile  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402
from datetime import datetime  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

import commands_media  # noqa: E402
import config  # noqa: E402
import db  # noqa: E402
import media_mod  # noqa: E402
import music_library  # noqa: E402
import music_taste  # noqa: E402
import orchestrator  # noqa: E402
import semantic_memory  # noqa: E402
import workflows  # noqa: E402
import yt_resolver  # noqa: E402


def _ensure_db_open() -> None:
    if not db.current_path():
        db.open_store(orchestrator._writable_data_dir())


def _clear_music_tables() -> None:
    _ensure_db_open()
    with db.connect() as conn:
        conn.execute("DELETE FROM music_history")
        conn.execute("DELETE FROM music_taste_profile")


def _vr(
    vid: str,
    title: str,
    artist: str,
    length: str = "3:45",
    *,
    shorts_url: bool = False,
    reel: bool = False,
    live: bool = False,
    official_badge: bool = False,
) -> dict:
    nav = {"reelWatchEndpoint": {"videoId": vid}} if reel else {
        "commandMetadata": {"webCommandMetadata": {"url": f"/shorts/{vid}" if shorts_url else f"/watch?v={vid}"}}
    }
    item = {
        "videoId": vid,
        "title": {"runs": [{"text": title}]},
        "ownerText": {"runs": [{"text": artist}]},
        "navigationEndpoint": nav,
    }
    if length:
        item["lengthText"] = {"simpleText": length}
    if live:
        item["badges"] = [{"metadataBadgeRenderer": {"style": "BADGE_STYLE_TYPE_LIVE_NOW", "label": "LIVE"}}]
    if official_badge:
        item["ownerBadges"] = [{"metadataBadgeRenderer": {"style": "BADGE_STYLE_TYPE_OFFICIAL_ARTIST", "tooltip": "Official Artist Channel"}}]
    return {"videoRenderer": item}


class TestYouTubeResolver(unittest.TestCase):
    def setUp(self):
        yt_resolver._SEARCH_CACHE.clear()

    def test_query_normalization_preserves_coldplay(self):
        self.assertEqual(yt_resolver.normalize_music_query("play some good coldplay on youtube"), "coldplay song")
        self.assertEqual(yt_resolver.normalize_music_query("play any lofi on youtube"), "lofi")
        self.assertEqual(yt_resolver.normalize_music_query("coldplay", augment=False), "coldplay")
        self.assertEqual(yt_resolver.normalize_music_query("play some music on youtube"), "top hits music audio")

    def test_rejects_shorts_live_short_duration_and_spam_and_ranks_official(self):
        initial_data = {
            "contents": {
                "twoColumnSearchResultsRenderer": {
                    "primaryContents": {
                        "sectionListRenderer": {
                            "contents": [
                                {
                                    "itemSectionRenderer": {
                                        "contents": [
                                            {"reelShelfRenderer": {"items": [_vr("shortReel11", "Coldplay #shorts", "Clips", "0:30", reel=True)["videoRenderer"]]}},
                                            _vr("shortUrl111", "Yellow Short", "Channel", "0:55", shorts_url=True),
                                            _vr("shortDur111", "Yellow Ringtone", "RingtoneHub", "0:42"),
                                            _vr("liveStream1", "Coldplay 24/7 Radio", "Radio", "", live=True),
                                            _vr("spamReact11", "Reaction to Coldplay Yellow", "Reactor", "6:12"),
                                            _vr("spamMeme111", "Coldplay Meme Compilation", "Memes", "4:10"),
                                            _vr("coverVid111", "Yellow Acoustic Cover", "BedroomSinger", "4:02"),
                                            _vr("officialV11", "Coldplay - Yellow (Official Video)", "Coldplay", "4:29", official_badge=True),
                                            _vr("topicVid111", "Yellow", "Coldplay - Topic", "4:27"),
                                        ]
                                    }
                                }
                            ]
                        }
                    }
                }
            }
        }
        fake_html = f"<html><script>var ytInitialData = {json.dumps(initial_data)};</script></html>"
        seen_urls = []

        def fake_fetch(url: str) -> str:
            seen_urls.append(url)
            return fake_html

        with mock.patch.object(yt_resolver, "_fetch_youtube_html", side_effect=fake_fetch):
            results = yt_resolver.search_youtube_music("coldplay yellow", limit=8)

        self.assertTrue(seen_urls and "sp=EgIQAQ%3D%3D" in seen_urls[0])
        ids = [r["videoId"] for r in results]
        self.assertNotIn("shortReel11", ids)
        self.assertNotIn("shortUrl111", ids)
        self.assertNotIn("shortDur111", ids)
        self.assertNotIn("liveStream1", ids)
        self.assertNotIn("spamReact11", ids)
        self.assertNotIn("spamMeme111", ids)
        self.assertEqual(set(ids), {"officialV11", "topicVid111", "coverVid111"})
        # Official / Topic rank ahead of cover
        self.assertIn(results[0]["videoId"], {"officialV11", "topicVid111"})
        self.assertEqual(results[-1]["videoId"], "coverVid111")

        with mock.patch.object(yt_resolver, "_fetch_youtube_html", side_effect=fake_fetch):
            play_url = yt_resolver.resolve_youtube_music_url("coldplay yellow")
        self.assertIn("watch?v=", play_url)
        self.assertNotIn("/shorts/", play_url)

    def test_yt_dlp_fallback_filters_shorts_and_short_clips(self):
        fake_info = {
            "entries": [
                {"id": "short111111", "url": "https://www.youtube.com/shorts/short111111", "title": "Short Clip", "duration": 25},
                {"id": "live1111111", "url": "https://www.youtube.com/watch?v=live1111111", "title": "Live", "is_live": True, "duration": 500},
                {"id": "valid111111", "url": "https://www.youtube.com/watch?v=valid111111", "title": "Kesariya (Official Audio)", "channel": "Sony Music India", "duration": 268},
            ]
        }
        fake_ydl = mock.MagicMock()
        fake_ydl.__enter__.return_value = fake_ydl
        fake_ydl.extract_info.return_value = fake_info

        with mock.patch.object(yt_resolver, "_fetch_youtube_html", return_value="<html>no json</html>"), \
                mock.patch("yt_dlp.YoutubeDL", return_value=fake_ydl):
            hits = yt_resolver.search_youtube_music("kesariya", limit=5)

        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["videoId"], "valid111111")


class TestOfflineMusicLibrary(unittest.TestCase):
    def test_bundled_intl_and_indian_catalog_and_size(self):
        intl = music_library.list_stations(region="intl", offline_only=True)
        indian = music_library.list_stations(region="indian", offline_only=True)
        self.assertGreaterEqual(len(intl), 4)
        self.assertGreaterEqual(len(indian), 4)

        total_bytes = 0
        for item in intl + indian:
            p = item["localPath"]
            self.assertTrue(os.path.isfile(p), f"Missing audio asset: {p}")
            sz = os.path.getsize(p)
            self.assertGreater(sz, 10_000)
            total_bytes += sz
        self.assertLessEqual(total_bytes, 80 * 1024 * 1024)

        catalog = music_library._load_catalog()
        tracks = catalog.get("tracks") or []
        self.assertEqual(len(tracks), 17)
        for track in tracks:
            self.assertTrue(track.get("source"), f"Missing attribution source for {track.get('id')}")
            self.assertTrue(track.get("license"), f"Missing license for {track.get('id')}")
            self.assertTrue(track.get("licenseUrl"), f"Missing license URL for {track.get('id')}")
            self.assertRegex(track.get("originalSha256", ""), r"^[0-9a-f]{64}$")
            self.assertRegex(track.get("fileSha256", ""), r"^[0-9a-f]{64}$")
            local_path = Path(music_library.bundled_music_dir()) / track["file"]
            self.assertEqual(hashlib.sha256(local_path.read_bytes()).hexdigest(), track["fileSha256"])
            if track.get("audioPolicy") == "original-bytes-unmodified":
                self.assertEqual(track["originalSha256"], track["fileSha256"])
        self.assertFalse(any(str(track.get("artist", "")).startswith("KALKI ") for track in tracks))

        resolved = music_library.resolve_local_track("local:indian-raag-yaman")
        self.assertIsNotNone(resolved)
        self.assertTrue(resolved["offline"])
        self.assertEqual(resolved["source"], "offline")
        self.assertEqual(resolved["mime"], "audio/mpeg")
        self.assertTrue(os.path.isfile(resolved["localPath"]))

    def test_path_traversal_containment(self):
        self.assertIsNone(music_library.resolve_local_track("../secret"))
        self.assertIsNone(music_library.resolve_local_track("local:../../etc/passwd"))
        self.assertIsNone(music_library._safe_join(music_library.bundled_music_dir(), "../server.py"))
        self.assertIsNone(music_library._safe_join(music_library.packs_dir(), "..\\..\\evil.mp3"))
        res = music_library.download_pack("../escape")
        self.assertFalse(res["ok"])


class TestDbMigrationAndMusicTaste(unittest.TestCase):
    def setUp(self):
        _clear_music_tables()

    def test_migration_9_tables_exist(self):
        _ensure_db_open()
        self.assertGreaterEqual(db.SCHEMA_VERSION, 9)
        with db.connect() as conn:
            tables = {
                r["name"]
                for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
        self.assertIn("music_history", tables)
        self.assertIn("music_taste_profile", tables)

    def test_feedback_blocks_disliked_and_cooldown_prevents_immediate_repeat(self):
        base_ts = 1_800_000_000.0
        # Like Indian Raag Yaman and dislike Intl Lo-Fi
        music_taste.set_feedback("local:indian-raag-yaman", 1, title="Raag Yaman Sitar & Tanpura", region="indian", mood_tags=["raga", "sitar"], now_ts=base_ts)
        music_taste.set_feedback("local:intl-lofi-study", -1, title="Midnight Study Lo-Fi", region="intl", mood_tags=["lofi"], now_ts=base_ts)

        recs = music_taste.recommend_tracks(limit=12, now_ts=base_ts + 10)
        rec_ids = [r["trackId"] for r in recs]
        self.assertNotIn("local:intl-lofi-study", rec_ids)
        self.assertEqual(recs[0]["trackId"], "local:indian-raag-yaman")

        # Record a play start on Raag Yaman -> enters 6h cooldown
        music_taste.record_event(
            "local:indian-raag-yaman",
            title="Raag Yaman Sitar & Tanpura",
            event_type="start",
            region="indian",
            mood_tags=["raga", "sitar"],
            now_ts=base_ts + 20,
        )
        recs_during_cooldown = music_taste.recommend_tracks(limit=8, now_ts=base_ts + 600)
        self.assertNotIn("local:indian-raag-yaman", [r["trackId"] for r in recs_during_cooldown])

        # After > 6h, Raag Yaman is eligible again
        recs_after_cooldown = music_taste.recommend_tracks(limit=8, now_ts=base_ts + music_taste.COOLDOWN_SECONDS + 120)
        self.assertIn("local:indian-raag-yaman", [r["trackId"] for r in recs_after_cooldown])

    def test_skips_penalize_and_completions_boost_and_priors_work(self):
        base_ts = 1_800_100_000.0
        music_taste.record_event("local:intl-upbeat-drive", title="Solaris", event_type="skip", played_sec=8.0, duration_sec=32.0, genre="electronic", mood_tags=["upbeat"], now_ts=base_ts)
        music_taste.record_event("local:indian-bansuri-lofi", title="Bansuri", event_type="complete", played_sec=32.0, duration_sec=32.0, genre="indian-lofi", mood_tags=["bansuri", "lofi"], now_ts=base_ts + 50)
        summary = music_taste.get_taste_summary()
        top_tag_names = [t["tag"] for t in summary["topTags"]]
        self.assertIn("bansuri", top_tag_names)

        # Memory prior without network
        fake_mem = mock.Mock()
        fake_mem.documents = [{"topic": "Music", "text": "Loves synthwave coding playlists", "tags": ["Music"]}]
        with mock.patch.object(semantic_memory, "memory", fake_mem), \
                mock.patch.object(workflows, "ACTIVE_STATE", "dev"):
            q = music_taste.pick_generic_query()
        self.assertTrue(bool(q))
        self.assertEqual(music_taste.time_bucket(datetime(2026, 12, 3, 8, 0)), "morning")
        self.assertEqual(music_taste.time_bucket(datetime(2026, 12, 3, 19, 0)), "evening")


class TestOrchestratorCommandsMediaAndWatcher(unittest.TestCase):
    def setUp(self):
        _clear_music_tables()

    def test_resolve_builtin_track_tag_matching_and_indian_catalog(self):
        self.assertEqual(orchestrator.resolve_builtin_track("synthwave")["trackId"], "local:intl-synthwave-focus")
        self.assertEqual(orchestrator.resolve_builtin_track("jazz")["trackId"], "local:intl-night-market")
        self.assertEqual(orchestrator.resolve_builtin_track("piano")["trackId"], "local:intl-rainy-jazz-piano")
        self.assertIn(orchestrator.resolve_builtin_track("workout")["trackId"], {"local:intl-upbeat-drive", "local:indian-tabla-focus"})
        self.assertEqual(orchestrator.resolve_builtin_track("raga")["trackId"], "local:indian-raag-yaman")
        self.assertEqual(orchestrator.resolve_builtin_track("sitar")["trackId"], "local:indian-raag-yaman")
        bansuri_fallback = orchestrator.resolve_builtin_track("bansuri")
        self.assertEqual(bansuri_fallback["region"], "indian")
        self.assertNotIn("bansuri", bansuri_fallback["tags"])
        sufi_fallback = orchestrator.resolve_builtin_track("sufi")
        self.assertEqual(sufi_fallback["region"], "indian")
        self.assertNotIn("sufi", sufi_fallback["tags"])
        self.assertIn("local:indian-", orchestrator.resolve_builtin_track("hindi")["trackId"])
        self.assertIn("local:indian-", orchestrator.resolve_builtin_track("bollywood")["trackId"])

        generic = orchestrator.resolve_builtin_track("some music")
        self.assertTrue(generic.get("title"))

    def test_resolve_audio_stream_info_offline_radio_and_fallback(self):
        local_info = orchestrator.resolve_audio_stream_info(track_id="local:intl-lofi-study")
        self.assertIsNotNone(local_info)
        self.assertTrue(local_info["offline"])
        self.assertEqual(local_info["source"], "offline")
        self.assertTrue(os.path.isfile(local_info["localPath"]))

        radio_info = orchestrator.resolve_audio_stream_info(track_id="radio:lofi")
        self.assertIsNotNone(radio_info)
        self.assertTrue(radio_info["url"].startswith("https://"))

        # Empty call preserves legacy radio fallback contract
        empty_info = orchestrator.resolve_audio_stream_info("")
        self.assertEqual(empty_info["mime"], "audio/mpeg")
        self.assertTrue(empty_info["url"].startswith("https://"))

        # Failed yt_dlp extraction falls back to offline local track before radio
        with mock.patch("yt_dlp.YoutubeDL", side_effect=RuntimeError("offline")):
            fb_info = orchestrator.resolve_audio_stream_info(video_id="jfKfPfyJRdk")
        self.assertTrue(fb_info["offline"])
        self.assertEqual(fb_info["source"], "offline")
        self.assertTrue(os.path.isfile(fb_info["localPath"]))

    def test_play_some_music_on_youtube_unified_in_commands_media(self):
        played = []
        deps = {
            "spotify": mock.Mock(is_configured=lambda: True),
            "media": mock.Mock(now_playing_json=lambda: {"title": "Nothing playing"}),
            "open_url": mock.Mock(),
            "set_volume": mock.Mock(return_value=True),
            "open_apple_music": mock.Mock(),
            "music_app": lambda: "spotify",
            "play_builtin": lambda query="": played.append(query) or {"title": "Midnight Study Lo-Fi", "artist": "KALKI Studio"},
        }
        handled, reply = commands_media.music_command("play some music on youtube", deps)
        self.assertTrue(handled)
        # Naming YouTube opens YouTube: it never quietly plays in KALKI Music instead.
        self.assertIn("YouTube", reply)
        self.assertEqual(played, [])
        deps["open_url"].assert_called_once()
        deps["spotify"].play.assert_not_called()

        # Without play_builtin, opens YouTube directly with clean normalized query
        open_calls = []
        deps_no_builtin = {
            "spotify": mock.Mock(is_configured=lambda: False),
            "media": mock.Mock(now_playing_json=lambda: {"title": "Nothing playing"}),
            "open_url": lambda u: open_calls.append(u),
            "set_volume": mock.Mock(return_value=True),
            "open_apple_music": mock.Mock(),
        }
        with mock.patch.object(commands_media, "get_youtube_play_url", return_value="https://www.youtube.com/watch?v=abc123def45&autoplay=1") as gurl:
            h2, r2 = commands_media.music_command("play arijit singh on youtube", deps_no_builtin)
        self.assertTrue(h2)
        gurl.assert_called_once_with("arijit singh")
        self.assertIn("Playing arijit singh on YouTube", r2)
        self.assertEqual(len(open_calls), 1)

    def test_external_gsmtc_watcher_logs_only_when_enabled(self):
        with mock.patch.object(config, "MUSIC_HISTORY_ENABLED", True, create=True):
            state = media_mod._log_external_media_transition(
                {},
                {"status": "Playing", "mediaKind": "audio", "source": "Spotify", "title": "Kun Faya Kun", "artist": "A.R. Rahman", "duration": 470.0},
                now_ts=1000.0,
            )
            self.assertEqual(state["title"], "Kun Faya Kun")
            # Switching to another song after 10s records a skip
            state2 = media_mod._log_external_media_transition(
                state,
                {"status": "Playing", "mediaKind": "audio", "source": "Spotify", "title": "Nadaan Parinde", "artist": "A.R. Rahman", "duration": 380.0},
                now_ts=1010.0,
            )
            self.assertEqual(state2["title"], "Nadaan Parinde")
            # Cinema / KALKI Music should not be logged as external audio
            state3 = media_mod._log_external_media_transition(
                state2,
                {"status": "Playing", "mediaKind": "cinema", "source": "Netflix", "title": "Movie", "artist": ""},
                now_ts=1200.0,
            )
            self.assertEqual(state3, {})

        with db.connect() as conn:
            rows = conn.execute("SELECT title, event_type, skipped, completed FROM music_history ORDER BY id").fetchall()
        self.assertTrue(any(r["title"] == "Kun Faya Kun" and r["event_type"] == "start" for r in rows))
        self.assertTrue(any(r["title"] == "Kun Faya Kun" and r["skipped"] == 1 for r in rows))
        self.assertTrue(any(r["title"] == "Nadaan Parinde" and r["completed"] == 1 for r in rows))

        # Disabled flag blocks logging
        _clear_music_tables()
        with mock.patch.object(config, "MUSIC_HISTORY_ENABLED", False, create=True):
            res = media_mod._log_external_media_transition(
                {},
                {"status": "Playing", "mediaKind": "audio", "source": "Spotify", "title": "Muted Track", "artist": "Artist"},
                now_ts=2000.0,
            )
        self.assertEqual(res, {})
        with db.connect() as conn:
            cnt = conn.execute("SELECT COUNT(*) AS c FROM music_history").fetchone()["c"]
        self.assertEqual(cnt, 0)

    def test_workflows_offline_friendly_queries(self):
        for mode_name in ("study mode", "focus mode", "morning routine", "evening wrap"):
            steps = workflows.MODES[mode_name]
            music_steps = [s for s in steps if s[0] == "play_music"]
            self.assertTrue(music_steps, mode_name)
            tr = orchestrator.resolve_builtin_track(music_steps[0][1])
            self.assertTrue(tr.get("trackId", "").startswith("local:"), (mode_name, tr))

    def test_saved_playlist_metadata_refreshes_after_music_catalog_update(self):
        with tempfile.TemporaryDirectory() as tmp:
            playlist_path = Path(tmp) / "playlists.json"
            playlist_path.write_text(json.dumps([
                {
                    "id": "starter-indian",
                    "title": "Indian Raga, Sufi & Bansuri",
                    "tracks": [{
                        "id": "local:indian-tabla-focus",
                        "trackId": "local:indian-tabla-focus",
                        "title": "Tabla Focus Pulse",
                        "artist": "KALKI Rhythm",
                        "offline": True,
                    }],
                },
                {
                    "id": "custom-mix",
                    "title": "My mix",
                    "tracks": [{
                        "id": "local:indian-tabla-focus",
                        "trackId": "local:indian-tabla-focus",
                        "title": "Tabla Focus Pulse",
                        "artist": "KALKI Rhythm",
                        "offline": True,
                    }],
                },
            ], ensure_ascii=False), encoding="utf-8")
            with mock.patch.object(orchestrator, "PLAYLISTS_PATH", str(playlist_path)):
                rows = orchestrator.load_playlists()

        starter, custom = rows
        self.assertEqual(starter["title"], "Indian Instruments & Bollywood")
        self.assertEqual(starter["tracks"][0]["title"], "Santoor and Tabla at Assi Ghat, Varanasi")
        self.assertEqual(starter["tracks"][0]["artist"], "Samuel Corwin")
        self.assertEqual(custom["title"], "My mix")
        self.assertEqual(custom["tracks"][0]["title"], "Santoor and Tabla at Assi Ghat, Varanasi")


if __name__ == "__main__":
    unittest.main()
