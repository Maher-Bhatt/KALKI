"""W1-08 host execution hardening & signed confirmation regression tests."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import tempfile  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import coder  # noqa: E402
import config  # noqa: E402
import workflows  # noqa: E402


def test_host_execution_disabled_by_default_returns_warning():
    with mock.patch.object(config, "ALLOW_HOST_CODE_EXECUTION", False, create=True):
        res = coder.run_inline("print('hi')", lang="python")
        assert res.get("blocked") == "host_execution_disabled"
        assert "WARNING:" in res.get("warning", "")


def test_signed_exec_token_binds_digest_is_single_use_and_expires():
    digest_a = coder.code_digest("print(1)", "python")
    digest_b = coder.code_digest("print(2)", "python")
    tok = coder.issue_exec_confirmation_token(digest_a, ttl_sec=60)

    # Mismatched payload digest is rejected (without consuming token if check runs on mismatch)
    ok_bad, msg_bad = coder.verify_exec_confirmation_token(tok, digest_b)
    assert ok_bad is False and "invalid" in msg_bad.lower()

    # Exact digest passes once
    ok1, msg1 = coder.verify_exec_confirmation_token(tok, digest_a)
    assert ok1 is True and msg1 == ""

    # Single-use replay is rejected
    ok2, msg2 = coder.verify_exec_confirmation_token(tok, digest_a)
    assert ok2 is False and "already used" in msg2.lower()

    # Tampered token rejected
    ok3, _ = coder.verify_exec_confirmation_token(tok[:-4] + "0000", digest_a)
    assert ok3 is False


def test_run_inline_requires_signed_token_even_when_enabled():
    with mock.patch.object(config, "ALLOW_HOST_CODE_EXECUTION", True, create=True), \
            mock.patch.object(coder, "SCRIPTS_DIR", tempfile.mkdtemp()):
        blocked = coder.run_inline("print(1)", lang="python")
        assert blocked.get("blocked") == "confirmation_required"
        assert "WARNING:" in blocked.get("warning", "")

        tok = coder.issue_exec_confirmation_token(coder.code_digest("print(42)", "python"))
        with mock.patch("subprocess.run", return_value=mock.Mock(stdout="42\n", stderr="", returncode=0)) as mrun:
            ran = coder.run_inline("print(42)", lang="python", confirm_token=tok)
            assert ran.get("code") == 0
            assert ran.get("stdout") == "42\n"
            assert "WARNING:" in ran.get("warning", "")
            assert mrun.called


def test_powershell_invocation_never_uses_execution_policy_bypass():
    with mock.patch.object(config, "ALLOW_HOST_CODE_EXECUTION", True, create=True), \
            mock.patch.object(coder, "SCRIPTS_DIR", tempfile.mkdtemp()), \
            mock.patch("subprocess.run", return_value=mock.Mock(stdout="ok", stderr="", returncode=0)) as mrun:
        res = coder.run_inline("Write-Output 'ok'", lang="powershell", native_approved=True)
        assert res.get("code") == 0
        cmd = mrun.call_args.args[0]
        assert "Bypass" not in cmd
        assert "-NoProfile" in cmd
        assert mrun.call_args.kwargs.get("shell") is False


def test_workflow_run_cmd_requires_explicit_interactive_approval():
    import server
    with mock.patch.object(config, "ALLOW_HOST_CODE_EXECUTION", True, create=True), \
            mock.patch.object(workflows, "MODES", {"test_cmd_mode": [("run_cmd", "echo hello")]}), \
            mock.patch.object(server, "ask_native_permission", return_value=False) as mask, \
            mock.patch("subprocess.Popen") as mpopen:
        res = workflows.run_mode("test_cmd_mode", trigger_type="test", force=True)
        assert mask.called
        assert not mpopen.called
        assert res.get("ok") is False or "blocked" in str(res).lower()
