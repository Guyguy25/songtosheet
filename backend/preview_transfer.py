"""Best-effort handoff of a preview, with a five-minute per-job retry buffer."""
from queue import Empty
import math
import os
import re
import tempfile
import time
from pathlib import Path

queue = None
TTL = 300
MAX_CLIP = 4 * 1024 * 1024


def key(job):
    return (job["youtube_id"], (job.get("excerpt") or {}).get("start_ms", 0),
            (job.get("excerpt") or {}).get("end_ms", 30000), bool(job.get("smart_intro")))


def partition(job):
    return job["id"] + ("-retry" if job.get("fresh_audio") else "")


def put(bus, job, data):
    bus.put((key(job), data), partition=partition(job), partition_ttl=TTL, block=False)


def get(bus, job, timeout=0):
    item = bus.get(partition=partition(job), block=bool(timeout), timeout=timeout or None)
    if item and item[0] == key(job):
        return item[1]


def pack(audio, section, route, elapsed):
    if not 0 < audio.stat().st_size <= MAX_CLIP:
        return None
    return dict(blob=audio.read_bytes(), suffix=audio.suffix, duration=section[1] if section else None,
                route=route, elapsed=elapsed)


def prefetch(bus, job):
    from track_link import download_youtube_section
    from preview_intro import MAX_SHIFT
    video, start, end, smart = key(job)
    if not (re.fullmatch(r"[a-f0-9]{24}", job["id"]) and re.fullmatch(r"[A-Za-z0-9_-]{11}", video)
            and 0 <= start < end <= 86400000 and 500 <= end-start <= 30000):
        return
    previous = get(bus, job)
    if previous:
        if not previous.get("local"):
            put(bus, job, previous)
        return
    started = time.monotonic()
    put(bus, job, dict(running=time.time()))
    result = None
    trace = []
    try:
        extra = MAX_SHIFT if smart and start == 0 and end == 30000 else 0
        with tempfile.TemporaryDirectory() as folder:
            section = download_youtube_section(video, Path(folder), start/1000, end/1000 + extra + .5, timeout=22, trace=trace, method="cpu")
            if section and math.isfinite(section[1]) and section[1] > 0:
                result = pack(section[0], section, "parallel", round((time.monotonic()-started)*1000))
    finally:
        packet = result or dict(miss=True, elapsed=round((time.monotonic()-started)*1000))
        packet["trace"] = trace
        put(bus, job, packet)


def receive(job, directory, original):
    if queue is None or job.get("force_full") or os.getenv("TRACK_YOUTUBE_SECTIONS", "1") == "0":
        return original()
    stats = job["audio_stats"] = {"route": "local"}
    started = time.monotonic()
    try:
        data = get(queue, job)
        if not data and job.get("prefetch_expected") and not job.get("force_full"):
            # A warm worker can beat the CPU marker by a few hundred milliseconds.
            try:
                data = get(queue, job, .75)
            except Empty:
                pass
        if data and data.get("local"):
            data = get(queue, job)
        if data and "running" in data:
            remaining = max(0, min(24, 24 - (time.time()-data["running"])))
            stats["route"] = "timeout"
            # A slow GPU can arrive after the producer deadline, with both
            # the running marker and a finished packet already queued.
            data = get(queue, job, remaining)
        elif not data:
            # Warm GPU got here before the CPU. Skip the redundant CPU request.
            put(queue, job, dict(local=True))
        if data and data.get("trace"):
            job.setdefault("audio_trace", []).extend(data["trace"])
        if data and "elapsed" in data:
            stats["cpu_ms"] = data["elapsed"]
        if data and data.get("miss"):
            stats["route"] = "fallback"
        if data and data.get("blob") and re.fullmatch(r"\.[a-zA-Z0-9]{1,6}", data["suffix"]):
            audio = directory / ("prepared" + data["suffix"])
            audio.write_bytes(data["blob"])
            stats["route"] = data["route"]
            try:
                put(queue, job, dict(data, route="reuse", trace=[]))
            except Exception:
                pass
            return audio, (audio, data["duration"]) if data["duration"] is not None else None
    except Empty:
        stats["route"] = "timeout"
    except Exception as exc:
        stats["route"] = "unavailable"
        print("preview handoff", type(exc).__name__, flush=True)
    finally:
        stats["handoff_ms"] = round((time.monotonic()-started)*1000)
    if stats.get("cpu_ms", 0) >= 15000 or stats["route"] == "timeout" or (
            stats["route"] == "fallback" and not job.get("smart_intro")):
        job["skip_slow_section"] = True
    audio, section = original()
    stats["full"] = section is None
    try:
        saved = pack(audio, section, "reuse", 0)
        if saved:
            put(queue, job, saved)
    except Exception:
        pass
    return audio, section
