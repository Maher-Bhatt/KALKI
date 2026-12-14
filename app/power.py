"""Lock, sleep, restart and shut down Windows, and report honestly whether Windows accepted it.

Every caller (typed or spoken commands, the AI's system_control tool, workflows) goes through
here, after the user approved the action. Shutdown and restart count down so "cancel the
shutdown" can still stop them.
"""
import ctypes
import os
import subprocess
import threading
from typing import Tuple

Result = Tuple[bool, str]

SHUTDOWN_DELAY_S = 20
RESTART_DELAY_S = 10

# shutdown.exe exit codes
_ALREADY_PENDING = 1190   # ERROR_SHUTDOWN_IS_SCHEDULED
_NOTHING_TO_CANCEL = 1116  # ERROR_NO_SHUTDOWN_IN_PROGRESS
_NO_RIGHTS = 5            # ERROR_ACCESS_DENIED


def _shutdown_exe() -> str:
    path = os.path.join(os.environ.get("SystemRoot") or r"C:\Windows", "System32", "shutdown.exe")
    return path if os.path.isfile(path) else "shutdown.exe"


def _run(*args: str) -> int:
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    return subprocess.run([_shutdown_exe(), *args], capture_output=True, timeout=15, creationflags=flags).returncode


def _countdown(flag: str, delay: int, what: str) -> Result:
    if os.name != "nt":
        return False, "That only works on Windows."
    try:
        code = _run(flag, "/t", str(delay))
    except (OSError, subprocess.SubprocessError) as exc:
        return False, f"I couldn't reach Windows to {what}: {exc}"
    if code == 0:
        verb = "Shutting down" if flag == "/s" else "Restarting"
        return True, f"{verb} in {delay} seconds. Save your work, or say \"cancel the shutdown\" to stop it."
    if code == _ALREADY_PENDING:
        return False, "A shutdown or restart is already counting down. Say \"cancel the shutdown\" to stop it."
    if code == _NO_RIGHTS:
        return False, f"Windows didn't let me {what} (access denied)."
    return False, f"Windows refused to {what} (code {code})."


def shutdown(delay: int = SHUTDOWN_DELAY_S) -> Result:
    return _countdown("/s", max(0, int(delay)), "shut down")


def restart(delay: int = RESTART_DELAY_S) -> Result:
    return _countdown("/r", max(0, int(delay)), "restart")


def cancel() -> Result:
    if os.name != "nt":
        return False, "That only works on Windows."
    try:
        code = _run("/a")
    except (OSError, subprocess.SubprocessError):
        return False, "I couldn't reach Windows to cancel it."
    if code == 0:
        return True, "Cancelled. Your PC is staying on."
    if code == _NOTHING_TO_CANCEL:
        return False, "There's no shutdown or restart counting down right now."
    return False, f"Windows couldn't cancel it (code {code})."


def lock() -> Result:
    if os.name != "nt":
        return False, "That only works on Windows."
    try:
        ok = bool(ctypes.windll.user32.LockWorkStation())
    except Exception as exc:  # no user32 in this session (service, remote)
        return False, f"I couldn't lock the PC: {exc}"
    return (True, "Locking your PC.") if ok else (False, "Windows refused to lock the PC.")


def sleep() -> Result:
    """Suspend (not hibernate). SetSuspendState only returns after the PC wakes up, so it runs on
    its own thread and the reply goes out first."""
    if os.name != "nt":
        return False, "That only works on Windows."
    try:
        powrprof = ctypes.windll.powrprof
        is_allowed = getattr(powrprof, "IsPwrSuspendAllowed", None)
        if callable(is_allowed) and not bool(is_allowed()):
            return False, "Windows power policy reports sleep is disabled on this PC."
        suspend = powrprof.SetSuspendState
    except Exception as exc:
        return False, f"Sleep isn't available on this PC: {exc}"

    def _go() -> None:
        import logging
        import time
        time.sleep(1.5)  # let the spoken reply finish
        ok = bool(suspend(False, False, False))
        if not ok:
            code = ctypes.GetLastError()
            logging.getLogger("kalki.power").warning("SetSuspendState returned 0 (winerr=%s)", code)

    threading.Thread(target=_go, name="kalki-sleep", daemon=True).start()
    return True, "Going to sleep."
