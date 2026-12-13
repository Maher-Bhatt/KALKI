"""Windows hardware controls (audio, brightness, radios, sleep, capabilities & undo)."""
from __future__ import annotations

import os
import sys
import time

import config
import media_mod
import power
import undo


def _srv(name: str, fallback=None):
    mod = sys.modules.get("server")
    if mod is not None and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


def _get_volume_iface():
    if not _srv("PYCAW_OK", False):
        return None
    audio_utils = _srv("AudioUtilities")
    endpoint_cls = _srv("IAudioEndpointVolume")
    clsctx = _srv("CLSCTX_ALL")
    cast_fn = _srv("cast")
    pointer_fn = _srv("POINTER")
    if audio_utils is None:
        return None
    try:
        import comtypes
        try:
            comtypes.CoInitialize()
        except (OSError, RuntimeError):
            pass
    except ImportError:
        pass
    devices = audio_utils.GetSpeakers()
    if not devices:
        return None
    endpoint = getattr(devices, "EndpointVolume", None)
    if endpoint is not None:
        return endpoint
    interface = devices.Activate(endpoint_cls._iid_, clsctx, None)
    return cast_fn(interface, pointer_fn(endpoint_cls))


def get_volume():
    try:
        iface = _srv("_get_volume_iface", _get_volume_iface)()
        if not iface:
            return None
        return max(0, min(100, round(float(iface.GetMasterVolumeLevelScalar()) * 100)))
    except Exception:
        return None


def get_mute():
    try:
        iface = _srv("_get_volume_iface", _get_volume_iface)()
        if not iface:
            return None
        return bool(iface.GetMute())
    except Exception:
        return None


def set_volume(level_0_100):
    log = _srv("log", print)
    try:
        iface = _srv("_get_volume_iface", _get_volume_iface)()
        if not iface:
            return False
        lvl = max(0.0, min(1.0, float(level_0_100) / 100.0))
        iface.SetMasterVolumeLevelScalar(lvl, None)
        return True
    except Exception as exc:
        log(f"set_volume error: {exc}")
        return False


def set_mute(mute):
    try:
        iface = _srv("_get_volume_iface", _get_volume_iface)()
        if not iface:
            return False
        iface.SetMute(1 if mute else 0, None)
        return True
    except Exception:
        return False


_BRIGHTNESS_CACHE = {"ts": 0.0, "val": None, "supported": None, "backend": "", "reason": ""}
_CALLBACK_STORE = {}


def _WINFUNCTYPE_CACHE(name, ctype_fn):
    def _wrap(py_fn):
        cb = ctype_fn(py_fn)
        _CALLBACK_STORE[name] = cb
        return cb
    return _wrap


def _wmi_brightness_get():
    try:
        import wmi
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except (ImportError, OSError, RuntimeError):
            pass
        c = wmi.WMI(namespace="root\\wmi")
        items = c.WmiMonitorBrightness()
        if items:
            return max(0, min(100, int(items[0].CurrentBrightness)))
    except Exception as exc:
        import logging
        logging.getLogger(__name__).debug("WMI brightness get failed: %s", exc)
    return None


def _wmi_brightness_set(level: int) -> bool:
    try:
        import wmi
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except (ImportError, OSError, RuntimeError):
            pass
        c = wmi.WMI(namespace="root\\wmi")
        methods = c.WmiMonitorBrightnessMethods()
        if methods:
            methods[0].WmiSetBrightness(int(level), 1)
            return True
    except Exception as exc:
        import logging
        logging.getLogger(__name__).debug("WMI brightness set failed: %s", exc)
    return False


def _ddcci_monitors():
    """Yield open DXVA2 physical monitor handles (caller must destroy)."""
    if os.name != "nt":
        return []
    import ctypes
    from ctypes import POINTER, Structure, WINFUNCTYPE, byref
    from ctypes.wintypes import BOOL, DWORD, HANDLE, HDC, HMONITOR, LPARAM, RECT, WCHAR

    class _PHYSICAL_MONITOR(Structure):
        _fields_ = [("handle", HANDLE), ("description", WCHAR * 128)]

    monitors = []

    @_WINFUNCTYPE_CACHE("ddcci_enum", WINFUNCTYPE(BOOL, HMONITOR, HDC, POINTER(RECT), LPARAM))
    def _cb(hmon, _hdc, _rect, _lp):
        monitors.append(HMONITOR(hmon))
        return True

    user32 = ctypes.windll.user32
    dxva2 = ctypes.windll.dxva2
    if not user32.EnumDisplayMonitors(None, None, _cb, 0):
        return []
    handles = []
    for hm in monitors:
        cnt = DWORD()
        if not dxva2.GetNumberOfPhysicalMonitorsFromHMONITOR(hm, byref(cnt)) or cnt.value <= 0:
            continue
        arr = (_PHYSICAL_MONITOR * cnt.value)()
        if dxva2.GetPhysicalMonitorsFromHMONITOR(hm, cnt.value, arr):
            for phys in arr:
                handles.append(phys.handle)
    return handles


def _ddcci_brightness_get():
    if os.name != "nt":
        return None
    try:
        import ctypes
        from ctypes import byref
        from ctypes.wintypes import DWORD
        dxva2 = ctypes.windll.dxva2
        handles = _ddcci_monitors()
        val = None
        for h in handles:
            try:
                lo, cur, hi = DWORD(), DWORD(), DWORD()
                if val is None and dxva2.GetMonitorBrightness(h, byref(lo), byref(cur), byref(hi)):
                    span = max(1, hi.value - lo.value)
                    val = max(0, min(100, round(((cur.value - lo.value) / span) * 100)))
            finally:
                try:
                    dxva2.DestroyPhysicalMonitor(h)
                except (OSError, RuntimeError) as exc:
                    import logging
                    logging.getLogger(__name__).debug("DestroyPhysicalMonitor failed: %s", exc)
        return val
    except Exception:
        return None


def _ddcci_brightness_set(level: int) -> bool:
    if os.name != "nt":
        return False
    try:
        import ctypes
        from ctypes import byref
        from ctypes.wintypes import DWORD
        dxva2 = ctypes.windll.dxva2
        handles = _ddcci_monitors()
        ok_count = 0
        for h in handles:
            try:
                lo, cur, hi = DWORD(), DWORD(), DWORD()
                if dxva2.GetMonitorBrightness(h, byref(lo), byref(cur), byref(hi)):
                    target = int(lo.value + (hi.value - lo.value) * (level / 100.0))
                    if dxva2.SetMonitorBrightness(h, target):
                        ok_count += 1
            finally:
                try:
                    dxva2.DestroyPhysicalMonitor(h)
                except (OSError, RuntimeError) as exc:
                    import logging
                    logging.getLogger(__name__).debug("DestroyPhysicalMonitor failed: %s", exc)
        return ok_count > 0
    except Exception:
        return False


def get_brightness_details():
    if os.name != "nt":
        return {"supported": False, "level": None, "backend": "", "reason": "Windows only"}
    now = time.time()
    if now - _BRIGHTNESS_CACHE["ts"] < 4.0 and _BRIGHTNESS_CACHE["supported"] is not None:
        return {
            "supported": bool(_BRIGHTNESS_CACHE["supported"]),
            "level": _BRIGHTNESS_CACHE["val"],
            "backend": _BRIGHTNESS_CACHE["backend"],
            "reason": _BRIGHTNESS_CACHE["reason"],
        }
    val = _wmi_brightness_get()
    if val is not None:
        _BRIGHTNESS_CACHE.update({"ts": now, "val": val, "supported": True, "backend": "wmi", "reason": ""})
        return {"supported": True, "level": val, "backend": "wmi", "reason": ""}
    ddcci_val = _ddcci_brightness_get()
    if ddcci_val is not None:
        _BRIGHTNESS_CACHE.update({"ts": now, "val": ddcci_val, "supported": True, "backend": "ddcci", "reason": ""})
        return {"supported": True, "level": ddcci_val, "backend": "ddcci", "reason": ""}
    reason = "Monitor does not expose WMI internal backlight or DDC/CI brightness."
    _BRIGHTNESS_CACHE.update({"ts": now, "val": None, "supported": False, "backend": "", "reason": reason})
    return {"supported": False, "level": None, "backend": "", "reason": reason}


def get_brightness():
    return _srv("get_brightness_details", get_brightness_details)().get("level")


def set_brightness(level_0_100):
    if os.name != "nt":
        return False, "Brightness control requires Windows."
    level = max(0, min(100, int(level_0_100)))
    if _wmi_brightness_set(level):
        _BRIGHTNESS_CACHE.update({"ts": time.time(), "val": level, "supported": True, "backend": "wmi", "reason": ""})
        return True, f"Brightness set to {level}%."
    if _ddcci_brightness_set(level):
        _BRIGHTNESS_CACHE.update({"ts": time.time(), "val": level, "supported": True, "backend": "ddcci", "reason": ""})
        return True, f"External display brightness set to {level}% (DDC/CI)."
    return False, "Display brightness unavailable (monitor may have DDC/CI disabled in its OSD)."


def _analyze_screen_asked(question: str = ""):
    screen_log = _srv("screen_log")
    vision = _srv("vision")
    with screen_log.reason(f"you asked \"{(question or 'about the screen')[:60]}\"", "voice"):
        return vision.analyze_screen(question)


def _volume_snapshot() -> dict:
    return {"level": _srv("get_volume", get_volume)(), "muted": _srv("get_mute", get_mute)()}


def _restore_volume(prev: dict) -> None:
    if prev.get("muted") is not None:
        _srv("set_mute", set_mute)(bool(prev["muted"]))
    if prev.get("level") is not None and not _srv("set_volume", set_volume)(int(prev["level"])):
        raise RuntimeError("Windows didn't accept the volume change.")


def _offer_volume_undo(before: dict, action: str, source: str = "user") -> None:
    if before.get("level") is None and before.get("muted") is None:
        return
    _srv("undo", undo).offer("volume", action, _restore_volume, before, source=source)


def _offer_brightness_undo(before, action: str, source: str = "user") -> None:
    if before is None:
        return

    def _restore(prev: dict) -> None:
        ok, msg = _srv("set_brightness", set_brightness)(int(prev["level"]))
        if not ok:
            raise RuntimeError(msg)

    _srv("undo", undo).offer("brightness", action, _restore, {"level": before}, source=source)


def _offer_bluetooth_undo(before, action: str, source: str = "user") -> None:
    if before is None:
        return

    def _restore(prev: dict) -> None:
        ok, msg = _srv("set_bluetooth_enabled", set_bluetooth_enabled)(bool(prev["on"]))
        if not ok:
            raise RuntimeError(msg)

    _srv("undo", undo).offer("bluetooth", action, _restore, {"on": bool(before)}, source=source)


def _proc_exe(p) -> str:
    try:
        return p.exe() or ""
    except Exception:
        return ""


def _offer_reopen(name: str, paths: list, source: str = "user") -> None:
    paths = [x for x in paths if x]
    if not paths:
        return
    undo_mod = _srv("undo", undo)
    undo_mod.offer(f"close:{name.lower()}", f"Closed {name}", lambda prev: undo_mod.relaunch(prev["paths"]),
                   {"paths": paths}, source=source)


def get_radios_status() -> dict:
    """Inspect real Windows Wi-Fi and Bluetooth radio states via WinRT Radios API."""
    if os.name != "nt":
        return {"supported": False, "radios": [], "bluetoothOn": None, "wifiOn": None}
    try:
        import asyncio
        from winrt.windows.devices.radios import Radio

        async def _q():
            rs = await asyncio.wait_for(Radio.get_radios_async(), timeout=1.8)
            items = []
            bt = None
            wf = None
            for r in rs:
                k_val = int(getattr(r, "kind", 0))
                s_val = int(getattr(r, "state", 0))
                kind = "wifi" if k_val == 1 else "bluetooth" if k_val == 3 else "other"
                state = "on" if s_val == 1 else "off" if s_val == 2 else "disabled" if s_val == 3 else "unknown"
                if kind == "bluetooth":
                    bt = state == "on"
                elif kind == "wifi":
                    wf = state == "on"
                items.append({"name": str(getattr(r, "name", "") or kind), "kind": kind, "state": state})
            return {"supported": True, "radios": items, "bluetoothOn": bt, "wifiOn": wf}

        return _srv("media_mod", media_mod)._run_coro(_q(), timeout=2.5)
    except Exception as exc:
        return {"supported": False, "radios": [], "bluetoothOn": None, "wifiOn": None, "reason": str(exc)}


def set_bluetooth_enabled(enabled: bool) -> tuple[bool, str]:
    """Toggle Windows Bluetooth radio cleanly via WinRT Radio API."""
    if os.name != "nt":
        return False, "Bluetooth control requires Windows."
    try:
        import asyncio
        from winrt.windows.devices.radios import Radio, RadioState

        async def _set():
            await asyncio.wait_for(Radio.request_access_async(), timeout=2.0)
            rs = await asyncio.wait_for(Radio.get_radios_async(), timeout=2.0)
            target = RadioState.ON if enabled else RadioState.OFF
            found = False
            for r in rs:
                if int(getattr(r, "kind", 0)) == 3:
                    found = True
                    await asyncio.wait_for(r.set_state_async(target), timeout=2.0)
            return found

        ok = bool(_srv("media_mod", media_mod)._run_coro(_set(), timeout=3.0))
        if ok:
            return True, f"Bluetooth turned {'on' if enabled else 'off'}."
        return False, "No Bluetooth radio found on this PC."
    except Exception as exc:
        return False, f"Bluetooth toggle failed: {exc}"


def sleep_workstation_native() -> tuple[bool, str]:
    """Sleep the PC (power.sleep: returns right away, suspends a moment later)."""
    return _srv("power", power).sleep()


def get_system_capabilities() -> dict:
    """Real live OS/hardware capability readiness for Hardware Control & Settings."""
    cfg = _srv("config", config)
    ps = _srv("psutil")
    mm = _srv("media_mod", media_mod)
    vol = _srv("get_volume", get_volume)()
    mute = _srv("get_mute", get_mute)()
    bright = _srv("get_brightness_details", get_brightness_details)()
    radios = _srv("get_radios_status", get_radios_status)()
    sessions = mm.get_sessions_summary()
    hw = getattr(cfg, "HARDWARE_PROFILE", {}) or {}
    if not hw or hw.get("gpu") == "Integrated Graphics" or hw.get("display") == "unknown":
        try:
            import hardware_detect
            hw = hardware_detect.detect_hardware()
            cfg.HARDWARE_PROFILE = hw
        except Exception as exc:
            import logging
            logging.getLogger(__name__).debug("Hardware profile refresh failed: %s", exc)
    try:
        import wifi_security
        wifi = {"connection": wifi_security.current_connection()} if wifi_security.is_supported() else {}
    except Exception as exc:
        wifi = {"ok": False, "error": str(exc)}
    bat = None
    try:
        b = ps.sensors_battery() if ps else None
        if b:
            bat = {"present": True, "percent": round(b.percent), "plugged": bool(b.power_plugged)}
        else:
            bat = {"present": False, "reason": "Desktop AC power (no battery sensor)"}
    except Exception:
        bat = {"present": False}
    return {
        "ok": True,
        "hardware": hw,
        "volume": {"supported": vol is not None, "level": vol, "muted": mute, "backend": "pycaw" if _srv("PYCAW_OK", False) else ""},
        "brightness": bright,
        "mediaSession": sessions,
        "radios": radios,
        "wifi": {
            "available": bool((wifi.get("connection") or wifi.get("current") or {}).get("ssid")),
            "ssid": (wifi.get("connection") or wifi.get("current") or {}).get("ssid") or "",
            "error": wifi.get("error") or "",
        },
        "battery": bat,
        "screenAwareness": bool(getattr(cfg, "ALLOW_SCREEN_AWARENESS", True)),
    }
