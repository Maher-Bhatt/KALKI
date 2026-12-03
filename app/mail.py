"""
KALKI Mail — IMAP inbox scan.
Requires EMAIL_ADDRESS + EMAIL_APP_PASSWORD set in config.py.
For Gmail, generate an App Password at https://myaccount.google.com/apppasswords
"""

import imaplib
import email
import email.utils
import logging
import re
import smtplib
from email.header import decode_header
from email.message import EmailMessage
from datetime import datetime

import config

_log = logging.getLogger("kalki.mail")


IMPORTANT_KEYWORDS = [
    "urgent", "important", "asap", "action required", "deadline",
    "invoice", "payment", "due", "expir", "security", "verify",
    "password", "login attempt", "alert", "warning",
    "interview", "offer", "exam", "meeting",
]


def _decode(s):
    if not s:
        return ""
    try:
        parts = decode_header(s)
    except Exception:
        return s
    out = ""
    for txt, enc in parts:
        if isinstance(txt, bytes):
            try:
                out += txt.decode(enc or "utf-8", "ignore")
            except Exception:
                out += txt.decode("utf-8", "ignore")
        else:
            out += txt
    return out.strip()


def is_configured() -> bool:
    return bool(getattr(config, "EMAIL_ADDRESS", "") and getattr(config, "EMAIL_APP_PASSWORD", ""))


def _connect():
    if not (getattr(config, "EMAIL_ADDRESS", "") and getattr(config, "EMAIL_APP_PASSWORD", "")):
        raise RuntimeError("Email not configured. Set EMAIL_ADDRESS and "
                           "EMAIL_APP_PASSWORD in config.py.")
    M = imaplib.IMAP4_SSL(config.IMAP_SERVER, config.IMAP_PORT, timeout=15)
    M.login(config.EMAIL_ADDRESS, config.EMAIL_APP_PASSWORD)
    return M


def get_unread_count():
    m = None
    try:
        m = _connect()
        m.select("inbox")
        status, msgs = m.search(None, "UNSEEN")
        if status == "OK":
            return len(msgs[0].split())
        return 0
    except Exception:
        return 0
    finally:
        if m:
            try:
                m.logout()
            except Exception as exc:
                _log.debug("imap logout: %s", exc)


def _vip_senders() -> list[str]:
    raw = getattr(config, "EMAIL_VIP_SENDERS", []) or []
    if isinstance(raw, str):
        raw = [part.strip() for part in raw.split(",")]
    return [str(item).strip().lower() for item in raw if str(item or "").strip()]


def _is_vip(from_header: str) -> bool:
    vips = _vip_senders()
    if not vips:
        return False
    _, addr = email.utils.parseaddr(from_header or "")
    addr_l = addr.strip().lower()
    raw_l = (from_header or "").strip().lower()
    for vip in vips:
        if vip.startswith("@"):
            if addr_l.endswith(vip):
                return True
        elif vip == addr_l or vip in raw_l:
            return True
    return False


def _is_bulk(msg) -> bool:
    if (msg.get("List-Unsubscribe") or "").strip():
        return True
    prec = (msg.get("Precedence") or "").strip().lower()
    if prec in ("bulk", "list", "junk"):
        return True
    auto_sub = (msg.get("Auto-Submitted") or "").strip().lower()
    if auto_sub and auto_sub != "no":
        return True
    if (msg.get("X-Auto-Response-Suppress") or "").strip():
        return True
    return False


def _extract_uid(meta: bytes | str, fallback: str) -> str:
    meta_bytes = meta if isinstance(meta, bytes) else str(meta or "").encode("ascii", "ignore")
    m = re.search(rb"\bUID\s+(\d+)", meta_bytes)
    return m.group(1).decode("ascii") if m else fallback


def _parsed_date_ts(date_str: str):
    if not date_str:
        return None
    try:
        dt = email.utils.parsedate_to_datetime(date_str)
        return dt.timestamp() if dt is not None else None
    except Exception:
        return None


def _smtp_settings():
    imap_host = str(getattr(config, "IMAP_SERVER", "") or "")
    smtp_server = str(getattr(config, "SMTP_SERVER", "") or "").strip() or (
        imap_host.replace("imap", "smtp", 1) if "imap" in imap_host.lower() else imap_host
    )
    try:
        smtp_port = int(getattr(config, "SMTP_PORT", 587) or 587)
    except (TypeError, ValueError):
        smtp_port = 587
    return smtp_server, smtp_port


def check_inbox(limit=10, only_unread=True):
    try:
        M = _connect()
    except Exception as e:
        return {"ok": False, "error": str(e)}

    try:
        M.select("INBOX")
        rc, ids = M.search(None, "UNSEEN" if only_unread else "ALL")
        if rc != "OK":
            return {"ok": False, "error": f"search failed: {rc}"}

        raw_ids = (ids[0] or b"").split() if ids else []
        try:
            limit_int = max(0, int(limit or 0))
        except (TypeError, ValueError):
            limit_int = 10
        id_list = raw_ids[-limit_int:] if limit_int > 0 else []
        entries = []
        for idx, eid in enumerate(reversed(id_list)):
            eid_str = eid.decode("ascii", "ignore") if isinstance(eid, bytes) else str(eid)
            rc, data = M.fetch(eid, "(UID RFC822.HEADER)")
            if rc != "OK" or not data or not isinstance(data[0], tuple) or len(data[0]) < 2:
                rc, data = M.fetch(eid, "(RFC822.HEADER)")
            if rc != "OK" or not data or not isinstance(data[0], tuple) or len(data[0]) < 2:
                continue
            raw_hdr = data[0][1]
            if not isinstance(raw_hdr, (bytes, bytearray)):
                continue
            uid = _extract_uid(data[0][0], eid_str)
            msg = email.message_from_bytes(bytes(raw_hdr))
            subj = _decode(msg.get("Subject", ""))
            frm = _decode(msg.get("From", ""))
            date = msg.get("Date", "")
            msg_id = _decode(msg.get("Message-ID") or msg.get("Message-Id") or "").strip() or f"imap-uid-{uid}"
            blob = (subj + " " + frm).lower()
            bulk = _is_bulk(msg)
            vip = _is_vip(frm)
            keyword_hit = any(k in blob for k in IMPORTANT_KEYWORDS)
            important = bool(vip or (keyword_hit and not bulk))
            entries.append((
                _parsed_date_ts(date),
                len(id_list) - idx,
                {
                    "uid": uid,
                    "messageId": msg_id,
                    "from": frm,
                    "subject": subj,
                    "date": date,
                    "important": important,
                    "isBulk": bulk,
                },
            ))
        if entries and all(ts is not None for ts, _, _ in entries):
            entries.sort(key=lambda item: (item[0], item[1]), reverse=True)
        emails = [item[2] for item in entries]
        return {"ok": True, "emails": emails, "count": len(emails)}
    finally:
        try:
            M.logout()
        except Exception as exc:
            _log.debug("imap logout: %s", exc)


def summary_for_speech(only_important=False, limit=5):
    r = check_inbox(limit=limit, only_unread=True)
    if "error" in r:
        return f"I can't reach your mail: {r['error']}"
    items = r["emails"]
    if only_important:
        items = [e for e in items if e["important"]]
    if not items:
        title = str(getattr(config, "OWNER_TITLE", "") or "").strip()
        suffix = f", {title}" if title else ""
        return (f"No important unread mail{suffix}." if only_important
                else f"No unread mail{suffix}.")
    lines = []
    for e in items[:limit]:
        short_from = e["from"].split("<")[0].strip().strip('"')[:30] or e["from"][:30]
        short_subj = e["subject"][:60]
        prefix = "Important: " if e["important"] else ""
        lines.append(f"{prefix}from {short_from}, subject {short_subj}")
    return (f"{len(items)} unread. " + ". Next: ".join(lines))[:600]


def test_connection(include_smtp: bool = False) -> dict:
    """Check IMAP login and optionally SMTP login cleanly."""
    if not is_configured():
        return {
            "ok": False,
            "imap": False,
            "smtp": False if include_smtp else None,
            "unread": 0,
            "error": "Email not configured. Set EMAIL_ADDRESS and EMAIL_APP_PASSWORD.",
        }
    imap_ok = False
    unread = 0
    errors = []
    m = None
    try:
        m = _connect()
        m.select("INBOX")
        rc, msgs = m.search(None, "UNSEEN")
        if rc == "OK" and msgs:
            unread = len((msgs[0] or b"").split())
        imap_ok = True
    except Exception as exc:
        errors.append(f"IMAP: {exc}")
    finally:
        if m is not None:
            try:
                m.logout()
            except Exception as exc:
                _log.debug("imap logout: %s", exc)

    smtp_ok = None
    if include_smtp:
        smtp_ok = False
        smtp_server, smtp_port = _smtp_settings()
        try:
            if smtp_port == 465:
                with smtplib.SMTP_SSL(smtp_server, smtp_port, timeout=15) as server:
                    server.login(config.EMAIL_ADDRESS, config.EMAIL_APP_PASSWORD)
            else:
                with smtplib.SMTP(smtp_server, smtp_port, timeout=15) as server:
                    server.ehlo()
                    server.starttls()
                    server.ehlo()
                    server.login(config.EMAIL_ADDRESS, config.EMAIL_APP_PASSWORD)
            smtp_ok = True
        except Exception as exc:
            errors.append(f"SMTP: {exc}")

    ok = bool(imap_ok and (smtp_ok if include_smtp else True))
    return {
        "ok": ok,
        "imap": imap_ok,
        "smtp": smtp_ok,
        "unread": unread,
        "error": "; ".join(errors),
    }


def mark_all_read():
    try:
        M = _connect()
    except Exception as e:
        return f"I can't reach your mail: {e}"
    
    try:
        M.select("INBOX")
        rc, ids = M.search(None, "UNSEEN")
        if rc != "OK":
            return "Failed to search inbox."
        
        id_list = (ids[0] or b"").split() if ids else []
        if not id_list:
            return "There are no unread emails to mark."
            
        for eid in id_list:
            M.store(eid, '+FLAGS', '\\Seen')
            
        return f"Successfully marked {len(id_list)} emails as read."
    finally:
        try:
            M.logout()
        except Exception as exc:
            _log.debug("imap logout: %s", exc)

def send_email(to_address, subject, body):
    """Sends an email using SMTP."""
    if not (getattr(config, "EMAIL_ADDRESS", "") and getattr(config, "EMAIL_APP_PASSWORD", "")):
        return "Email not configured. Set EMAIL_ADDRESS and EMAIL_APP_PASSWORD."
        
    msg = EmailMessage()
    msg.set_content(body)
    msg['Subject'] = subject
    msg['From'] = config.EMAIL_ADDRESS
    msg['To'] = to_address
    
    smtp_server, smtp_port = _smtp_settings()
    
    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_server, smtp_port, timeout=15) as server:
                server.login(config.EMAIL_ADDRESS, config.EMAIL_APP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_server, smtp_port, timeout=15) as server:
                server.starttls()
                server.login(config.EMAIL_ADDRESS, config.EMAIL_APP_PASSWORD)
                server.send_message(msg)
        return f"Email sent successfully to {to_address}."
    except Exception as e:
        return f"Failed to send email: {e}"
