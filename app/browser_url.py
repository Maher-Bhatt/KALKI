"""
Read the URL of the active browser tab via Windows UI Automation.

Lets KALKI act on "scan THIS website" — it grabs whatever is in the focused
browser's address bar (Chrome / Edge / Brave / Firefox). Best-effort and
never raises: returns a normalized URL string or None.
"""

import re

_URL_RE = re.compile(
    r"^(?:https?://)?"
    r"(?:[a-zA-Z0-9\-]+\.)+[a-zA-Z]{2,}"     # domain
    r"(?::\d+)?(?:[/?#]\S*)?$"
)

# Address-bar Edit controls are named like these across browsers.
_BAR_HINTS = ("address", "search", "url", "location")


def _normalize(val):
    if not val:
        return None
    val = val.strip().strip('"').split()[0] if val.strip() else ""
    if not val or " " in val:
        return None
    if not _URL_RE.match(val):
        return None
    if not val.startswith(("http://", "https://")):
        val = "https://" + val
    return val


def _ensure_comtypes_gen_dir():
    """Point comtypes.client.gen_dir at a writable user cache in frozen PyInstaller builds."""
    import os
    import sys
    try:
        import comtypes
        import comtypes.client
    except Exception:
        return
    if not getattr(sys, "frozen", False):
        return
    try:
        try:
            import runtime_paths
            base = runtime_paths.prepare_runtime().user_data_dir
        except Exception:
            base = os.path.join(os.environ.get("APPDATA", os.path.expanduser("~")), "KALKI")
        gen_dir = os.path.join(base, "comtypes_gen")
        os.makedirs(gen_dir, exist_ok=True)
        comtypes.client.gen_dir = gen_dir
        import comtypes.gen
        gen_path = getattr(comtypes.gen, "__path__", None)
        if isinstance(gen_path, list) and gen_dir not in gen_path:
            gen_path.insert(0, gen_dir)
    except Exception:
        pass


def get_active_url():
    """Return the URL in the focused browser's address bar, or None."""
    try:
        import comtypes
        import comtypes.client
        import win32gui
    except Exception:
        return None

    _ensure_comtypes_gen_dir()

    co_uninit = None
    try:
        comtypes.CoInitialize()
        co_uninit = comtypes.CoUninitialize
    except OSError as exc:
        if getattr(exc, "winerror", None) != -2147417850:
            return None

    uia = None
    root = None
    edits = None
    cond = None
    try:
        try:
            comtypes.client.GetModule("UIAutomationCore.dll")
            from comtypes.gen import UIAutomationClient as C
        except Exception:
            return None

        try:
            uia = comtypes.client.CreateObject(
                C.CUIAutomation, interface=C.IUIAutomation)
        except Exception:
            return None

        try:
            hwnd = win32gui.GetForegroundWindow()
            root = uia.ElementFromHandle(hwnd)
        except Exception:
            root = None
        if root is None:
            try:
                root = uia.GetFocusedElement()
            except Exception:
                return None

        try:
            cond = uia.CreatePropertyCondition(
                C.UIA_ControlTypePropertyId, C.UIA_EditControlTypeId)
            edits = root.FindAll(C.TreeScope_Descendants, cond)
        except Exception:
            return None

        best = None
        try:
            n = edits.Length
        except Exception:
            n = 0
        for i in range(n):
            try:
                el = edits.GetElement(i)
                name = (el.CurrentName or "").lower()
                pat = el.GetCurrentPattern(C.UIA_ValuePatternId)
                if not pat:
                    continue
                vp = pat.QueryInterface(C.IUIAutomationValuePattern)
                val = vp.CurrentValue
            except Exception:
                continue
            url = _normalize(val)
            if not url:
                continue
            # Prefer the control that names itself an address/search bar.
            if any(h in name for h in _BAR_HINTS):
                return url
            if best is None:
                best = url
        return best
    finally:
        edits = None
        cond = None
        root = None
        uia = None
        if co_uninit is not None:
            try:
                co_uninit()
            except Exception:
                pass
