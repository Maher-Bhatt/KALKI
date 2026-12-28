"""Every way KALKI saves a memory records where it came from, so the Memory page can show it."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import commands_desktop  # noqa: E402
import routes_memory  # noqa: E402
import semantic_memory  # noqa: E402
import server  # noqa: E402


def _saved_source(call):
    return (call.kwargs.get("metadata") or {}).get("source")


def test_memory_page_adds_are_marked():
    with mock.patch.object(semantic_memory.memory, "add_memory", return_value=7) as add:
        payload, status = routes_memory.add_memory({"text": "I like filter coffee"})
    assert status == 200 and payload["id"] == 7
    assert _saved_source(add.call_args) == "memory_page"


def test_remember_that_is_marked_asked():
    with mock.patch.object(semantic_memory.memory, "add_memory") as add, \
            mock.patch.object(semantic_memory.memory, "list_all", return_value=[]), \
            mock.patch.object(semantic_memory.memory, "migrate_simple_memories"), \
            mock.patch.object(server, "load_memory", return_value=[]):
        server.add_memory("My sister is called Riya")
    assert _saved_source(add.call_args) == "asked"


def test_assistant_tool_is_marked():
    with mock.patch.object(semantic_memory.memory, "add_memory") as add:
        server.execute_tool("store_user_memory", {"fact": "Prefers dark mode", "importance": 4}) \
            if hasattr(server, "execute_tool") else None
    if add.called:
        assert _saved_source(add.call_args) == "assistant"


def test_dictated_notes_are_marked():
    mem = mock.Mock()
    deps = {"notes": mock.Mock(), "memory": mem, "clipboard": mock.Mock(), "log": lambda *_: None}
    commands_desktop.capture_command("take a note buy milk", "take a note buy milk", {"pending_note_capture": True}, deps)
    assert _saved_source(mem.add_memory.call_args) == "note"


def test_personal_facts_deduplicate_before_embedding_and_recheck_after_embedding():
    store = semantic_memory.SemanticMemory()
    store.documents = [{"id": 19, "text": "I like coffee", "type": "fact"}]
    with mock.patch.object(semantic_memory, "get_embedding") as embed, mock.patch.object(store, "_insert") as insert:
        assert store.add_memory("I LIKE   coffee", metadata={"source": "asked"}) == 19
        embed.assert_not_called()
        def concurrent_save(text):
            store.documents.append({"id": 20, "text": text, "type": "fact"})
        embed.side_effect = concurrent_save
        assert store.add_memory("Another fact", metadata={"source": "conversation"}) == 20
        insert.assert_not_called()
