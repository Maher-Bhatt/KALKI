"""Exercise PDF ingestion with the installed reader, without any user files."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import io

import pytest

from app.core.file_intelligence import parse_binary_document


def test_pdf_text_and_page_numbers():
    pypdf = pytest.importorskip("pypdf")
    from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

    writer = pypdf.PdfWriter()
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    for word in ("First", "Second"):
        page = writer.add_blank_page(width=200, height=200)
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
        })
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 12 Tf 20 100 Td ({word}) Tj ET".encode("ascii"))
        page.replace_contents(stream)
    buffer = io.BytesIO()
    writer.write(buffer)
    assert parse_binary_document("sample.PDF", buffer.getvalue()) == (
        "--- Page 1 ---\nFirst\n\n--- Page 2 ---\nSecond"
    )
    assert parse_binary_document("bad.pdf", b"invalid").startswith("[Error parsing PDF")
