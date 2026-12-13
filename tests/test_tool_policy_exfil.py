"""Outbound tool policy tests. All web requests and approval callbacks are isolated."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import json  # noqa: E402
import sys  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest.mock import Mock  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import pytest  # noqa: E402

import server  # noqa: E402
import tool_policy  # noqa: E402


@pytest.fixture(autouse=True)
def isolated_turn():
    tool_policy.reset()
    server._take_tool_cards()
    yield
    tool_policy.reset()
    server._take_tool_cards()


@pytest.mark.parametrize(
    "source,tool,args,expected",
    [
        (None, "search_web", {"query": "weather in Ahmedabad"}, False),
        (None, "read_url", {"url": "https://docs.example/guide?lang=en"}, False),
        ("read_emails", "search_web", {"query": "draft notes"}, True),
        ("read_local_document", "search_web", {"query": "docs.example guide"}, True),
        ("read_url", "read_url", {"url": "https://other.example/guide?lang=en"}, True),
        ("read_emails", "read_url", {"url": "https://docs.example/guide?lang=en#intro"}, False),
        ("read_url", "read_url", {"url": "https://sub.docs.example/guide"}, True),
        ("read_emails", "read_url", {"url": "https://docs.example/other"}, True),
        ("read_local_document", "read_url", {"url": "https://docs.example:8443/guide"}, True),
        ("read_emails", "check_link_safety", {"url": "https://docs.example/guide"}, True),
        ("read_emails", "read_local_document", {"filename": "agenda.txt"}, False),
    ],
)
def test_outbound_approval_respects_taint_and_explicit_user_urls(source, tool, args, expected):
    tool_policy.trust_user_urls("Please read https://docs.example/guide.")
    if source:
        tool_policy.label_output(source, "Retrieved context")
    assert tool_policy.needs_approval(tool, tool_policy.prepare_args(tool, args)) is expected


def test_tainted_url_is_stripped_before_review_and_keeps_redirects_disabled_after_approval(monkeypatch):
    tool_policy.label_output("read_local_document", "Retrieved context")
    approval = Mock()
    execute = Mock(return_value="page content")
    monkeypatch.setattr(server, "_queue_confirmation", approval)
    monkeypatch.setattr(server, "_run_tool_call", execute)
    monkeypatch.setattr(server.approvals, "waiting", lambda: [])
    monkeypatch.setattr(server.action_registry, "start_execution", Mock(return_value="test-id"))
    monkeypatch.setattr(server.action_registry, "finish_execution", Mock())
    monkeypatch.setattr(server, "add_activity", Mock())

    reply = server.execute_tool_call("read_url", json.dumps({"url": "https://docs.example/guide?lang=en#intro"}))
    assert "needs the user's approval" in reply
    execute.assert_not_called()
    description, approved = approval.call_args.args
    assert description == "Read this web address: https://docs.example/guide"

    tool_policy.reset()
    approved()
    execute.assert_called_once_with("read_url", {"url": "https://docs.example/guide"}, restrict_redirects=True)


def test_clean_url_retains_query_and_tainted_approval_text_cannot_hide_extra_characters():
    args = {"url": "https://docs.example/guide?lang=en#intro"}
    assert tool_policy.prepare_args("read_url", args) == args
    tool_policy.label_output("read_emails", "Retrieved context")
    assert tool_policy.refusal("search_web", {"query": "a" * 501})


def test_tainted_read_redirects_are_rejected_before_destination_lookup(monkeypatch):
    verify_destination = Mock()
    monkeypatch.setattr(server, "_safe_public_url", verify_destination)
    handler = server._PublicRedirectsOnly(allow_redirects=False)
    with pytest.raises(ValueError, match="cannot follow a redirect"):
        handler.redirect_request(None, None, 302, "Found", {}, "https://docs.example/guide")
    verify_destination.assert_not_called()
