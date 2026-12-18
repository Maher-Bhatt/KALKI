"""Sample CPU time and working-set memory for an already-running KALKI process tree."""

import argparse
from datetime import datetime, timezone
import json
import platform
from statistics import mean
import time

import psutil

MIB = 1024 * 1024


def snapshot(root):
    samples = {}
    for process in [root, *root.children(recursive=True)]:
        try:
            with process.oneshot():
                key = (process.pid, process.create_time())
                cpu = process.cpu_times()
                samples[key] = (cpu.user + cpu.system, process.memory_info().rss)
        except psutil.NoSuchProcess:
            if process.pid == root.pid:
                raise
    return samples


def measure(root, seconds, interval):
    elapsed = 0.0
    cpu_seconds = 0.0
    memory = []
    previous_time = time.monotonic()
    deadline = previous_time + seconds
    previous = snapshot(root)
    expected_root = (root.pid, root.create_time())
    while previous_time < deadline:
        time.sleep(min(interval, deadline - previous_time))
        current = snapshot(root)
        now = time.monotonic()
        if expected_root not in current:
            raise RuntimeError("The selected process exited or restarted during sampling.")
        elapsed += now - previous_time
        cpu_seconds += sum(max(0, current[key][0] - previous[key][0]) for key in (current.keys() & previous.keys()))
        memory.append(sum(rss for _, rss in current.values()) / MIB)
        previous_time, previous = now, current
    return {
        "elapsed_seconds": round(elapsed, 2),
        "samples": len(memory),
        "logical_cpus": psutil.cpu_count(),
        "mean_cpu_percent_one_core": round(cpu_seconds / elapsed * 100, 2),
        "mean_process_tree_rss_mib": round(mean(memory), 2),
        "peak_sample_process_tree_rss_mib": round(max(memory), 2),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pid", type=int, help="PID of the KALKI desktop parent process.")
    parser.add_argument("--duration", type=int, default=60, help="Sampling duration in seconds.")
    parser.add_argument("--interval", type=float, default=1.0, help="Sampling interval in seconds.")
    parser.add_argument("--profile", required=True, choices=("fresh-defaults", "overlays-enabled"))
    args = parser.parse_args()
    if args.pid < 1 or args.duration < 1 or not 0.1 <= args.interval <= args.duration:
        parser.error("Provide a valid PID and an interval between 0.1 seconds and the sampling duration.")
    try:
        result = measure(psutil.Process(args.pid), args.duration, args.interval)
    except (psutil.Error, RuntimeError) as exc:
        parser.exit(1, f"Measurement failed: {exc}\n")
    print(json.dumps({
        "measured_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "platform": platform.platform(),
        "profile": args.profile,
        **result,
    }, indent=2))


if __name__ == "__main__":
    main()
