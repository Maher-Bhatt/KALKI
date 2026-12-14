"""Voice speed: Dead-key provider skipping."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Before anything from the app: a throwaway profile.

import os  # noqa: E402
import sys  # noqa: E402
import unittest  # noqa: E402
import urllib.error  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))
import server  # noqa: E402


class DeadKeyTests(unittest.TestCase):
    def setUp(self):
        server._PROVIDER_DEAD.clear()
        server._PROVIDER_FAILURES.clear()

    def test_404_skips_provider_until_key_changes(self):
        err = urllib.error.HTTPError("u", 404, "Not Found", None, None)
        with mock.patch.object(server.config, "GROQ_API_KEY", "key-one", create=True):
            server.mark_provider_failed("groq", err)
            self.assertFalse(server.is_provider_healthy("groq"))
            server._PROVIDER_FAILURES.clear()
            self.assertFalse(server.is_provider_healthy("groq"))
        with mock.patch.object(server.config, "GROQ_API_KEY", "key-two", create=True):
            self.assertTrue(server.is_provider_healthy("groq"))

    def test_timeout_is_short_lived(self):
        server.mark_provider_failed("groq", TimeoutError("slow"))
        self.assertEqual(server._PROVIDER_DEAD, {})


if __name__ == "__main__":
    unittest.main()
