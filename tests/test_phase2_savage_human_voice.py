"""Phase 2 tests: Hindi/Hinglish unfiltered Savage mode, venting vs abuse, human smalltalk, and greeting persistence."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import json  # noqa: E402
import tempfile  # noqa: E402
import types  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

import commands_chat  # noqa: E402
import mood  # noqa: E402
import persona  # noqa: E402
import server  # noqa: E402


def _cfg(**kw):
    return types.SimpleNamespace(**kw)


class TestPhase2MoodAndVenting(unittest.TestCase):
    def test_devanagari_list_has_no_duplicates_and_matches_new_insults(self):
        self.assertEqual(len(mood.DEVANAGARI_INSULTS), len(set(mood.DEVANAGARI_INSULTS)))

        for phrase in (
            "chutiyon", "chutiyapa", "ganduon", "loduon", "laude", "lauda",
            "gand", "gaand", "chut", "bakchod", "bakchodi", "bhadwa", "jhatu", "kameena",
            "tu mc hai", "abe bc", "teri maa ki", "bhen ke laude", "nikal lawde",
            "ch*tiya", "b*dk", "f*ck",
            "लौड़ा", "लवड़े", "गांड", "बकचोद", "चुटिया", "गांड।",
        ):
            self.assertTrue(mood.is_abusive(phrase), f"expected abusive: {phrase}")

    def test_everyday_sentences_and_boundaries_never_false_trigger(self):
        for safe in (
            "kutte ki tarah kaam kar raha hu",
            "is the BC ferry running",
            "take out the trash and post the mc results",
            "she graduated magna cum laude",
            "find a McDonald's near me",
            "this code sucks, help me fix it",
            "खिलौड़े बना रहे हैं",
        ):
            self.assertFalse(mood.is_abusive(safe), f"false trigger on: {safe}")

    def test_venting_vs_direct_assistant_abuse(self):
        for venting in (
            "fuck this compiler error",
            "ye code chutiya hai yaar",
            "this build is broken and sucks",
            "traffic ne dimag kharab kar diya",
            "ye laptop bakchod ho gaya hai",
        ):
            self.assertTrue(mood.is_venting(venting), f"expected venting: {venting}")
            self.assertFalse(mood.is_abusive_to_assistant(venting), f"venting treated as attack: {venting}")

        state = {}
        for _ in range(mood.LOCK_THRESHOLD + 2):
            self.assertIsNone(mood.update(state, "ye code chutiya hai yaar"))
        self.assertEqual(state["mood_aggressive_streak"], 0)

        for attack in (
            "you idiot",
            "fuck you",
            "tu chutiya hai",
            "you idiot, my build failed",
            "behenchod kaam kar",
        ):
            self.assertFalse(mood.is_venting(attack), f"attack treated as venting: {attack}")
            self.assertTrue(mood.is_abusive_to_assistant(attack), f"expected attack: {attack}")


class TestPhase2PersonaAndGreetingHistory(unittest.TestCase):
    def test_savage_badass_pro_max_and_human_rules(self):
        sav = persona.PERSONAS["savage"]["prompt"]
        self.assertIn("Badass Pro Max", sav)
        self.assertIn("Never use slurs targeting religion, caste, race, gender, or disability.", sav)
        self.assertIn("Hinglish", sav)
        self.assertIn("self-harm", sav.lower())
        for key in ("buddy", "savage", "calm"):
            self.assertIn("Happy to help!", persona.PERSONAS[key]["prompt"])
            self.assertIn("contractions", persona.PERSONAS[key]["prompt"])

    def test_all_nine_locales_have_greetings_and_weave_recent_topic(self):
        locales = ("hi-Latn", "hi-IN", "en-IN", "en-US", "en-GB", "es-ES", "fr-FR", "de-DE", "ja-JP")
        for loc in locales:
            self.assertIn(loc, persona._LOCALE_GREETINGS)
            persona._RECENT_GREETINGS.clear()
            seen = []
            for _ in range(10):
                res = persona.startup_greeting(
                    _cfg(PERSONA="savage", STT_LANGUAGE=loc, OWNER_NAME="Maher"),
                    reason="boot",
                    context_hint="Recent: Docker build",
                )
                self.assertEqual(res["mood"], "savage")
                self.assertIn("Docker build", res["text"], f"topic missing for {loc}: {res['text']}")
                seen.append(res["text"])
            self.assertGreaterEqual(len(set(seen)), 8, f"too repetitive for {loc}: {seen}")

    def test_greeting_history_persists_across_reloads(self):
        orig_path = persona._GREETING_HISTORY_PATH
        orig_recent = list(persona._RECENT_GREETINGS)
        with tempfile.TemporaryDirectory() as tmp:
            hist_path = Path(tmp) / "greetings.json"
            persona.set_greeting_history_path(hist_path)
            try:
                persona._RECENT_GREETINGS.clear()
                first = persona.startup_greeting(_cfg(PERSONA="buddy", STT_LANGUAGE="hi-Latn"))["text"]
                self.assertTrue(hist_path.is_file())
                saved = json.loads(hist_path.read_text(encoding="utf-8"))
                self.assertIn(first, saved)

                # Simulate process restart: clear RAM deque and reload from disk.
                persona._RECENT_GREETINGS.clear()
                persona.set_greeting_history_path(hist_path)
                self.assertIn(first, list(persona._RECENT_GREETINGS))
                second = persona.startup_greeting(_cfg(PERSONA="buddy", STT_LANGUAGE="hi-Latn"))["text"]
                self.assertNotEqual(second, first)
            finally:
                persona.set_greeting_history_path(orig_path)
                persona._RECENT_GREETINGS.clear()
                persona._RECENT_GREETINGS.extend(orig_recent)


class TestPhase2CommandsChatLocalization(unittest.TestCase):
    def test_no_happy_to_help_cliche_in_commands_chat(self):
        source = Path(commands_chat.__file__).read_text(encoding="utf-8")
        self.assertNotIn("Happy to help", source)

    def test_owner_title_does_not_disable_localized_smalltalk(self):
        with mock.patch.object(server.config, "OWNER_TITLE", "Boss", create=True), \
                mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "STT_LANGUAGE", "hi-Latn", create=True):
            reply = commands_chat.smalltalk_command("hello", hour=9)
            self.assertIsNotNone(reply)
            self.assertIn("Boss", reply)
            self.assertFalse(reply.startswith("Good morning,"), reply)

        with mock.patch.object(server.config, "OWNER_TITLE", "boss", create=True), \
                mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "STT_LANGUAGE", "en-IN", create=True):
            en_reply = commands_chat.smalltalk_command("hello", hour=9)
            self.assertTrue(en_reply.startswith("Good morning, boss."), en_reply)

    def test_localized_thanks_help_who_kind_messed_up(self):
        for lang, script_check in (("hi-Latn", None), ("hi-IN", lambda s: any(0x0900 <= ord(c) <= 0x097F for c in s))):
            with mock.patch.object(server.config, "STT_LANGUAGE", lang, create=True), \
                    mock.patch.object(server.config, "PERSONA", "savage", create=True):
                thanks = commands_chat.smalltalk_command("thanks")
                help_msg = commands_chat.smalltalk_command("what can you do", tools=["search_web"], modes=["Focus"])
                who = commands_chat.smalltalk_command("who are you")
                kind = commands_chat.smalltalk_command("i love you")
                messed = commands_chat.smalltalk_command("ugh i messed up the build")
                for out in (thanks, help_msg, who, kind, messed):
                    self.assertIsNotNone(out)
                    if script_check:
                        self.assertTrue(script_check(out), f"expected Devanagari for {lang}: {out}")
                self.assertIn("search web", help_msg)
                self.assertIn("Focus", help_msg)


if __name__ == "__main__":
    unittest.main()
