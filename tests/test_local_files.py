"""Tests for local_files.py Known-Folder search, safe OS open, security boundaries, and local_commands routing."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import tempfile  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

import local_commands  # noqa: E402
import local_files  # noqa: E402
import server  # noqa: E402


class TestLocalFiles(unittest.TestCase):
    def test_fuzzy_search_and_open_video_in_downloads(self):
        with tempfile.TemporaryDirectory() as tmp:
            dl = os.path.join(tmp, "Downloads")
            os.makedirs(dl, exist_ok=True)
            vid = os.path.join(dl, "instagram_reel_finder_2026.mp4")
            other = os.path.join(dl, "receipt.pdf")
            with open(vid, "wb") as f:
                f.write(b"fake mp4")
            time.sleep(0.02)
            with open(other, "wb") as f:
                f.write(b"pdf")

            with mock.patch.dict(os.environ, {"HOME": tmp, "USERPROFILE": tmp, "KALKI_TEST": "1"}), \
                    mock.patch.object(local_files, "_launch_shell_path") as launch:
                res = local_files.find_local_files("Instagram Reel Finder", folder="downloads", kind="video")
                self.assertTrue(res["ok"])
                self.assertEqual(res["matches"][0]["name"], "instagram_reel_finder_2026.mp4")

                open_res = local_files.open_local_file("Instagram Reel Finder", folder="downloads", kind="video")
                self.assertTrue(open_res["ok"])
                launch.assert_called_once()
                self.assertEqual(os.path.basename(launch.call_args.args[0]), "instagram_reel_finder_2026.mp4")

                # Natural Downloads prose in local_commands avoids Chrome Google Search
                launch.reset_mock()
                with mock.patch.object(server.webbrowser, "open") as wb:
                    handled, reply = local_commands.handle_local(
                        "in the download section there is a video file called Instagram Reel Finder open it"
                    )
                self.assertTrue(handled)
                self.assertIn("instagram_reel_finder_2026.mp4", reply.lower())
                wb.assert_not_called()
                launch.assert_called_once()

                # Even without mentioning Downloads, "open Instagram Reel Finder" opens local file instead of Googling
                launch.reset_mock()
                with mock.patch.object(server.webbrowser, "open") as wb2, \
                        mock.patch.object(server, "_open_app_by_name", return_value=False), \
                        mock.patch.object(server.app_launcher, "launch", return_value=None):
                    handled2, reply2 = local_commands.handle_local("open Instagram Reel Finder")
                self.assertTrue(handled2)
                self.assertIn("instagram_reel_finder_2026.mp4", reply2.lower())
                wb2.assert_not_called()

                # "open latest download" picks newest safe item (receipt.pdf)
                launch.reset_mock()
                handled3, reply3 = local_commands.handle_local("open latest download")
                self.assertTrue(handled3)
                self.assertIn("receipt.pdf", reply3.lower())

    def test_security_blocks_executables_secrets_ads_and_preserves_google_fallback(self):
        with tempfile.TemporaryDirectory() as tmp:
            dl = os.path.join(tmp, "Downloads")
            os.makedirs(dl, exist_ok=True)
            for bad in ("setup.exe", "script.ps1", "shortcut.lnk", "trap.html", ".env", "api_token.txt"):
                with open(os.path.join(dl, bad), "wb") as f:
                    f.write(b"x")

            with mock.patch.dict(os.environ, {"HOME": tmp, "USERPROFILE": tmp, "KALKI_TEST": "1"}), \
                    mock.patch.object(local_files, "_launch_shell_path") as launch:
                listed = local_files.list_folder("downloads")
                names = {item["name"] for item in listed["items"]}
                self.assertNotIn(".env", names)
                self.assertNotIn("api_token.txt", names)

                for exe_name in ("setup.exe", "script.ps1", "shortcut.lnk", "trap.html"):
                    r = local_files.open_local_file(path=os.path.join(dl, exe_name))
                    self.assertFalse(r["ok"])
                    self.assertTrue(r.get("blocked"))
                launch.assert_not_called()

                ads = local_files.is_safe_open_path(os.path.join(dl, "setup.exe::$DATA"))
                self.assertFalse(ads[0])

                # Unknown app still falls back to Google Search as expected by existing tests
                with mock.patch.object(server.webbrowser, "open") as wb:
                    handled, reply = local_commands.handle_local("open zzqqxxapp")
                self.assertTrue(handled)
                self.assertIn("zzqqxxapp", reply)
                wb.assert_called_once()


if __name__ == "__main__":
    unittest.main()
