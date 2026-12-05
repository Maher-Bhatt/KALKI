"""Tool cards and the pet status the desktop app reads (the old browser UI checks were removed with it)."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Before anything from the app: a throwaway profile.


import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import unittest.mock
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

import server  # noqa: E402



class ToolCards(unittest.TestCase):
    def setUp(self):
        server._take_tool_cards()
        self.addCleanup(server._take_tool_cards)

    def test_a_tool_that_ran_says_it_did(self):
        with unittest.mock.patch.object(server, "_run_tool_call", return_value="ok"):
            server.execute_tool_call("manage_tasks", json.dumps({"action": "list"}))
        card = server._take_tool_cards()[0]
        self.assertEqual((card["label"], card["status"]), ("Checked your tasks", "done"))

    def test_waiting_for_approval_never_says_done(self):
        server.execute_tool_call("send_email", json.dumps({"to_address": "a@example.com", "subject": "s", "body": "private"}))
        card = server._take_tool_cards()[0]
        self.assertEqual((card["label"], card["status"]), ("Send an email", "waiting"))
        with server._pending_lock:
            for key in [k for k, v in server._pending_approvals.items() if "a@example.com" in v["description"]]:
                del server._pending_approvals[key]

    def test_a_failure_is_shown_as_one(self):
        with unittest.mock.patch.object(server, "_run_tool_call", return_value="Error: no connection"):
            server.execute_tool_call("search_web", json.dumps({"query": "weather"}))
        card = server._take_tool_cards()[0]
        self.assertEqual((card["label"], card["status"], card["detail"]), ("Search the web", "failed", "weather"))

    def test_private_arguments_stay_off_the_card(self):
        card = server.tool_policy.tool_card("send_email", {"to_address": "a@example.com", "body": "secret text"}, "done")
        self.assertNotIn("secret text", json.dumps(card))

    def test_cards_are_taken_once(self):
        with unittest.mock.patch.object(server, "_run_tool_call", return_value="ok"):
            server.execute_tool_call("manage_tasks", json.dumps({"action": "list"}))
        self.assertEqual(len(server._take_tool_cards()), 1)
        self.assertEqual(server._take_tool_cards(), [])


class PetStatus(unittest.TestCase):
    def setUp(self):
        with server._pending_lock:
            self.saved = dict(server._pending_approvals)
            server._pending_approvals.clear()
        self.addCleanup(self.restore)

    def restore(self):
        with server._pending_lock:
            server._pending_approvals.clear()
            server._pending_approvals.update(self.saved)

    def test_shows_approvals_that_are_still_open(self):
        with server._pending_lock:
            server._pending_approvals["open"] = {"expires": time.time() + 60}
            server._pending_approvals["old"] = {"expires": time.time() - 60}
        self.assertEqual(server._pet_status()["pending"], 1)

    def test_working_only_while_a_reply_is_being_written(self):
        self.assertFalse(server._pet_status()["working"])
        reply = server._counting_reply(iter(["a", "b"]))
        self.assertFalse(server._pet_status()["working"])
        self.assertEqual(next(reply), "a")
        self.assertTrue(server._pet_status()["working"])
        list(reply)
        self.assertFalse(server._pet_status()["working"])

    def test_a_cancelled_reply_does_not_leave_it_working(self):
        reply = server._counting_reply(iter(["a", "b"]))
        next(reply)
        reply.close()
        self.assertFalse(server._pet_status()["working"])

    def test_a_failed_reply_does_not_leave_it_working(self):
        def broken():
            yield "a"
            raise RuntimeError("the AI service failed")

        with self.assertRaises(RuntimeError):
            list(server._counting_reply(broken()))
        self.assertFalse(server._pet_status()["working"])

    def test_music_status_is_read_whatever_its_capitals(self):
        original = server.STATE.get("cached_now_playing")
        self.addCleanup(server.STATE.__setitem__, "cached_now_playing", original)
        for text in ("Playing", "playing"):
            server.STATE["cached_now_playing"] = {"status": text}
            self.assertTrue(server._pet_status()["music"], text)
        server.STATE["cached_now_playing"] = "not a dict"
        self.assertFalse(server._pet_status()["music"])

    def test_the_route_needs_a_login(self):
        self.assertFalse(server.Handler._is_public_path(server.Handler, "/api/pet/status"))


