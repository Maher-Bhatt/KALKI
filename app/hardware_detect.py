"""Detect real local hardware safely on any thread (COM-initialized on Windows)."""
import ctypes
import logging
import platform
import psutil

_log = logging.getLogger("kalki.hardware")


def _detect_display_summary() -> str:
    if platform.system() != "Windows":
        return "Primary Display"
    try:
        user32 = ctypes.windll.user32
        w = int(user32.GetSystemMetrics(0))
        h = int(user32.GetSystemMetrics(1))
        mons = max(1, int(user32.GetSystemMetrics(80)))  # SM_CMONITORS
        res = f"{w}x{h}" if w > 0 and h > 0 else "Standard"
        return f"{res} ({mons} display{'s' if mons != 1 else ''})"
    except Exception:
        return "Primary Display"


def detect_hardware():
    ram_gb = round(psutil.virtual_memory().total / (1024 ** 3))
    cpu_name = platform.processor() or "System CPU"
    gpu_name = "Integrated Graphics"
    display_summary = _detect_display_summary()

    if platform.system() == "Windows":
        com_inited = False
        w = None
        try:
            try:
                import pythoncom
                pythoncom.CoInitialize()
                com_inited = True
            except Exception:
                com_inited = False

            import wmi
            w = wmi.WMI()
            try:
                cpus = [str(c.Name).strip() for c in w.Win32_Processor() if getattr(c, "Name", None)]
                if cpus:
                    cpu_name = " ".join(cpus[0].split())
            except Exception as exc:
                _log.debug("Win32_Processor lookup failed: %s", exc)
            try:
                controllers = [str(c.Name).strip() for c in w.Win32_VideoController() if getattr(c, "Name", None)]
                discrete = [n for n in controllers if any(
                    k in n for k in ("NVIDIA", "GeForce", "RTX", "GTX", "Radeon", "Arc", "AMD")
                )]
                gpu_name = discrete[0] if discrete else (controllers[0] if controllers else gpu_name)
            except Exception as exc:
                _log.debug("Win32_VideoController lookup failed: %s", exc)
        except Exception as exc:
            _log.debug("WMI hardware probe failed: %s", exc)
        finally:
            # Release WMI's COM wrappers while the apartment is still alive.
            # Otherwise later garbage collection can call IUnknown.Release after
            # CoUninitialize (observed as native access violations during imports).
            w = None
            import gc
            gc.collect()
            if com_inited:
                try:
                    import pythoncom
                    pythoncom.CoUninitialize()
                except Exception as exc:
                    _log.debug("COM uninit warning: %s", exc)

    return {"gpu": gpu_name, "cpu": cpu_name, "ram_gb": ram_gb, "display": display_summary}
