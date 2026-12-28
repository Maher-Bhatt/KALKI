"""Music library by voice: liked songs, playlists by name, "what was that song?", the queue.

English, Hinglish and Hindi. Playback, YouTube lookups and saving playlists are faked.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import time  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import db  # noqa: E402
import music_lists  # noqa: E402
import music_taste  # noqa: E402
import orchestrator  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db():
    if not db.current_path():
        db.open_store(orchestrator._writable_data_dir())
    with db.connect() as conn:
        conn.execute("DELETE FROM music_history")
        conn.execute("DELETE FROM music_taste_profile")


class Deps:
    def __init__(self, now=None, playlists=None, queue=None):
        self.now = now or {}
        self.lists = playlists if playlists is not None else [
            {"id": "starter-lofi", "title": "Deep Work & Focus", "tracks": [{"title": "Midnight Study Lo-Fi", "trackId": "local:intl-lofi-study"}]},
            {"id": "pl-gym", "title": "Gym Bangers", "tracks": []},
        ]
        self.played = None
        self.saved = None
        self.q = queue or {"queue": [], "queueIndex": 0}

    def build(self):
        return {
            "now_playing": lambda: self.now,
            "play_list": self._play,
            "playlists": lambda: self.lists,
            "save_playlists": self._save,
            "resolve": lambda q: {"videoId": "RESOLVED123", "title": q},
            "set_feedback": music_taste.set_feedback,
            "queue": lambda: self.q,
        }

    def _play(self, tracks, start=0):
        self.played = (list(tracks), start)
        return {"ok": True}

    def _save(self, lists):
        self.saved = lists


def run(text, deps):
    return music_lists.library_command(text, deps.build())


SONG = {"title": "Raat Bhar", "artist": "Vishal Bhardwaj", "source": "Apple Music", "status": "Playing"}


@pytest.mark.parametrize("words", ["like this", "I love this song", "add this to my liked songs", "ye gaana pasand hai", "ये गाना पसंद है"])
def test_like_this_then_play_my_liked_songs(words):
    d = Deps(now=dict(SONG))
    ok, reply = run(words, d)
    assert ok and "liked songs" in reply and "Raat Bhar" in reply
    for play_words in ("play my liked songs", "meri pasand ke gaane chalao", "पसंदीदा गाने चलाओ", "play my favourite songs"):
        d.played = None
        ok, reply = run(play_words, d)
        assert ok and d.played and d.played[0][0]["title"] == "Raat Bhar", play_words


def test_a_later_dislike_removes_a_song_from_liked():
    music_taste.set_feedback("yt-abcdefghijk", 1, title="Song A", artist="X", now_ts=time.time() - 50)
    music_taste.set_feedback("yt-abcdefghijk", -1, title="Song A", artist="X", now_ts=time.time())
    music_taste.set_feedback("local:intl-lofi-study", 1, title="Midnight Study Lo-Fi")
    titles = [t["title"] for t in music_lists.liked_tracks()]
    assert titles == ["Midnight Study Lo-Fi"]
    assert music_lists.liked_tracks()[0]["trackId"] == "local:intl-lofi-study"


def test_no_liked_songs_yet():
    ok, reply = run("play my liked songs", Deps())
    assert ok and "haven't liked" in reply


@pytest.mark.parametrize("words", ["add this to my study playlist", "ise study playlist mein daalo", "इसे स्टडी प्लेलिस्ट में डालो"])
def test_add_this_to_a_new_playlist_creates_it(words):
    d = Deps(now=dict(SONG))
    ok, reply = run(words, d)
    assert ok and "new playlist" in reply
    made = d.saved[-1]
    assert made["tracks"][0]["title"] == "Raat Bhar"
    assert made["tracks"][0]["videoId"] == "RESOLVED123"  # an Apple Music song gets a playable copy


def test_add_this_to_an_existing_playlist_and_no_duplicates():
    d = Deps(now=dict(SONG))
    ok, reply = run("add this song to gym", d)
    assert ok and reply.startswith("Added") and "Gym Bangers" in reply
    ok, reply = run("add this to my gym playlist", d)
    assert ok and "already in Gym Bangers" in reply
    assert len(d.lists[1]["tracks"]) == 1


def test_adding_needs_something_playing():
    ok, reply = run("add this to my study playlist", Deps(now={"title": "Nothing playing"}))
    assert ok and "Nothing is playing" in reply


def test_play_a_playlist_by_name():
    d = Deps()
    ok, reply = run("play my deep work playlist", d)
    assert ok and d.played and "Deep Work & Focus" in reply
    ok, reply = run("play my gym playlist", d)
    assert ok and "empty" in reply
    # Not one of yours: the normal "play ..." search handles it.
    assert run("play the lofi hip hop playlist", Deps(playlists=[])) is None


@pytest.mark.parametrize("words", [
    "what was that song from earlier", "which was the song earlier", "what was the last song i played",
    "pehle wala gaana kaun sa tha", "pichla gaana kaun sa tha", "पहले कौन सा गाना था",
])
def test_what_was_that_song_from_earlier(words):
    now = time.time()
    music_taste.record_event("ext:spotify:kesariya:arijit", title="Kesariya", artist="Arijit Singh", event_type="start", source="Spotify", now_ts=now - 1800)
    music_taste.record_event("yt-zzzzzzzzzzz", title="Raat Bhar", artist="Vishal Bhardwaj", event_type="start", now_ts=now - 30)
    ok, reply = run(words, Deps(now=dict(SONG)))
    assert ok and "Kesariya by Arijit Singh" in reply, reply
    assert "30 minutes ago" in reply


def test_nothing_earlier():
    ok, reply = run("what was that song from earlier", Deps())
    assert ok and "don't have any songs" in reply


@pytest.mark.parametrize("words", ["what's next in the queue", "up next", "what song is next", "agla kaun sa gaana hai", "अगला गाना कौन सा है"])
def test_whats_next_in_the_queue(words):
    q = {"queue": [{"title": "A", "artist": "X"}, {"title": "B", "artist": "Y"}, {"title": "C", "artist": "KALKI Music"}], "queueIndex": 0}
    ok, reply = run(words, Deps(queue=q))
    assert ok and reply == "Up next: B by Y, then C."


@pytest.mark.parametrize("words", ["play kesariya", "play some lofi", "what's playing", "next song", "like a rolling stone", "add milk to my shopping list"])
def test_other_requests_are_left_alone(words):
    assert run(words, Deps(now=dict(SONG))) is None


def test_play_list_looks_up_songs_without_a_source(monkeypatch):
    started = {}
    monkeypatch.setattr(orchestrator, "resolve_builtin_track", lambda q: {"videoId": "FOUND000001", "title": q, "artist": ""})
    monkeypatch.setattr(orchestrator, "play_builtin", lambda **kw: started.update(kw) or {"ok": True, "title": kw.get("title")})
    monkeypatch.setattr(orchestrator, "_record_taste_safe", lambda *a, **k: None)
    res = orchestrator.play_list([{"title": "Kesariya", "artist": "Arijit Singh"}, {"title": "Local", "trackId": "local:intl-lofi-study"}])
    assert res["ok"] and started["video_id"] == "FOUND000001"
    state = orchestrator.current_queue_state()
    assert [x["title"] for x in state["queue"]] == ["Kesariya", "Local"] and state["queueIndex"] == 0
    assert orchestrator.remove_from_queue(0)["ok"] is False  # the playing song stays
    assert orchestrator.remove_from_queue(1)["ok"] is True
    assert len(orchestrator.current_queue_state()["queue"]) == 1


def test_study_routine_queues_real_music_before_optional_editor(monkeypatch):
    import app_launcher
    import focus
    import music_library
    import scheduler_mod
    import workflows

    monkeypatch.setattr(orchestrator, "_active_builtin_track", dict(orchestrator._active_builtin_track))
    monkeypatch.setattr(orchestrator, "_active_queue", [])
    monkeypatch.setattr(orchestrator, "_active_index", 0)
    monkeypatch.setattr(orchestrator, "_record_taste_safe", lambda *a, **k: None)
    monkeypatch.setattr(orchestrator.events, "publish", lambda *a, **k: None)
    monkeypatch.setattr(workflows, "ACTIVE_STATE", "")
    monkeypatch.setattr(workflows, "app_is_open", lambda *a: False)
    monkeypatch.setattr(app_launcher, "launch", lambda *_: False)

    def missing(*args):
        raise FileNotFoundError("No editor")

    monkeypatch.setattr(workflows.subprocess, "Popen", missing)
    durations, spoken = [], []
    monkeypatch.setattr(focus, "start", lambda m: durations.append(m) or {"minutes": m})
    monkeypatch.setattr(scheduler_mod, "record_run", lambda *a, **k: None)
    result = workflows._run_mode_steps("study mode", speak_fn=spoken.append, set_volume_fn=lambda v: None)
    assert durations == [45] and spoken and "queued" in spoken[0]
    assert result["ok"]
    assert any(s["action"] == "open_app" and s["status"] == "skipped" for s in result["steps"])
    queue = orchestrator.current_queue_state()["queue"]
    assert len({item["trackId"] for item in queue}) == 6
    assert all(item["offline"] and item["trackId"].startswith("local:study-") for item in queue)
    assert sum(item["durationSec"] for item in queue) > 840
    for item in queue:
        assert orchestrator.current_builtin_track()["trackId"] == item["trackId"]
        assert music_library.resolve_local_track(item["trackId"])["localPath"]
        orchestrator.control_builtin("next")
    assert orchestrator.current_builtin_track()["trackId"] == queue[0]["trackId"]
    assert orchestrator.play_builtin("study music")["trackId"] != queue[0]["trackId"]


def test_study_does_not_announce_failed_playback(monkeypatch):
    import focus
    import scheduler_mod
    import workflows

    spoken = []
    monkeypatch.setattr(workflows, "ACTIVE_STATE", "")
    monkeypatch.setattr(focus, "start", lambda m: {"minutes": m})
    monkeypatch.setattr(orchestrator, "set_music_volume", lambda v: None)
    monkeypatch.setattr(orchestrator, "play_builtin", lambda **k: {"ok": False, "error": "not available"})
    monkeypatch.setattr(scheduler_mod, "record_run", lambda *a, **k: None)
    result = workflows._run_mode_steps("study mode", speak_fn=spoken.append)
    assert not result["ok"] and not spoken and result["error"] == "not available"
