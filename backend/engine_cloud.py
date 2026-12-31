"""Glue between the Modal app and the existing worker, kept free of heavy imports.

The wake endpoint and the watchdog run in a small CPU image: they only need this
module and `requests`.  The GPU function imports track_worker lazily."""
import hmac
import os
from pathlib import Path

_engines = None


def wake_allowed(authorization, secret):
    """True only for 'Bearer <secret>' with a non-empty secret (constant-time compare)."""
    if not secret or not authorization or not authorization.startswith("Bearer "):
        return False
    return hmac.compare_digest(authorization[len("Bearer "):].encode(), secret.encode())


def site_call(url, token, *, timeout=30):
    """Minimal client for the site's worker API: call(action, **fields) -> dict."""
    import requests

    def call(action, **fields):
        response = requests.post(url.rstrip("/") + "/api/track", json={"action": action, **fields},
                                 headers={"Authorization": f"Bearer {token}"}, timeout=timeout, allow_redirects=False)
        response.raise_for_status()
        return response.json()
    return call


def queue_has_job(call):
    return bool(call("peek").get("queued"))


def watchdog_queue_has_job(call, *, sleep=None):
    """Retry only the read-only queue peek; never repeat a mutating worker action."""
    import time
    import requests

    sleep = sleep or time.sleep
    delays = (2, 5)
    for attempt in range(1, len(delays) + 2):
        try:
            result = queue_has_job(call)
        except (requests.exceptions.HTTPError, requests.exceptions.ConnectionError,
                requests.exceptions.Timeout) as error:
            response = getattr(error, "response", None)
            status = response.status_code if response is not None else None
            transient = (isinstance(error, (requests.exceptions.ConnectionError,
                                           requests.exceptions.Timeout)) or
                         status in (408, 429, 500, 502, 503, 504))
            retry = transient and attempt <= len(delays)
            # Do not log request headers, response bodies, or credentials.
            print(f"watchdog_peek status={status} error={type(error).__name__} "
                  f"attempt={attempt} retry={retry}", flush=True)
            if not retry:
                # Preserve Modal's native alert on a persistent or non-transient failure.
                raise
            sleep(delays[attempt - 1])
        else:
            if attempt > 1:
                print(f"watchdog_peek recovered attempt={attempt}", flush=True)
            return result


_pot_server = None


def start_pot_server():
    """Keep the bgutil PO-token server running (default http://127.0.0.1:4416).

    yt-dlp then asks it for tokens instead of starting a Node script per download."""
    global _pot_server
    home = os.getenv("TRACK_YTDLP_POT_HOME")
    if not home or (_pot_server is not None and _pot_server.poll() is None):
        return
    import subprocess

    try:
        _pot_server = subprocess.Popen(["node", "build/main.js"], cwd=home, stdout=subprocess.DEVNULL,
                                       stderr=subprocess.DEVNULL)
    except OSError as error:
        print(f"Serveur de jetons YouTube indisponible : {error}", flush=True)


def prepare_engines():
    """Fast part (once per container): engine handles and the YouTube token server, no model loaded."""
    global _engines
    if _engines is None:
        from track_worker import load_engines

        start_pot_server()
        _engines = load_engines()
        # YourMT3+ needs ~20-30 s to import and load in its own process: start it (and Tsumugi)
        # now, at container boot, instead of after the job is claimed. Starting a process is quick;
        # the model loads in the background.
        from track_worker import _warm

        for child in (_engines.piano, _engines.guitar):
            if child is not None:
                _warm(child)
    return _engines


_warmed = False


def warm_engines(loaded):
    """Slow part (once per container): load the models into memory / onto the GPU."""
    global _warmed
    if _warmed:
        return
    from track_worker import _warm, load_note_model

    try:
        import torch

        print(f"process_queue: GPU visible pour Demucs = {torch.cuda.is_available()}", flush=True)
    except ImportError:
        pass
    load_note_model()
    # Transkun is only needed for piano recordings: it loads on first use.
    if loaded.piano is not None:
        _warm(loaded.piano)
    if loaded.guitar is not None:
        # Tsumugi starts in its own process; the first transcription waits for it if needed.
        import threading

        threading.Thread(target=_warm, args=(loaded.guitar,), daemon=True).start()
    # Load Demucs and run one tiny pass so the first separation skips the GPU set-up.
    # This runs while the job's audio downloads (8 cores: no contention with it).
    import stem_separation

    # CPU-only analysis setup can overlap GPU model initialization. Wait for
    # both before inference, even on an exception in one of the warmups.
    import threading
    separation = threading.Thread(target=stem_separation.warm, daemon=True)
    separation.start()
    try:
        from audio_warmup import warm_audio_analysis

        print(f"process_queue: analyses audio prêtes en {warm_audio_analysis():.1f}s", flush=True)
    except Exception as error:
        print(f"Préchauffage des analyses audio impossible : {error}", flush=True)
    finally:
        separation.join()
    _warmed = True


def engines():
    """Load and warm everything now (used by the benchmark)."""
    loaded = prepare_engines()
    warm_engines(loaded)
    return loaded


def run_drain(cache=Path("/tmp/songtosheet-cache"), time_budget=570, idle_wait=0, on_job=None, idle_window=0):
    """Process the queue until it is empty. Returns the number of jobs taken.

    time_budget stays under process_queue's 600 s timeout."""
    import time

    if idle_wait == 0:
        # Woken for a job that already waits: YourMT3+ serves it before any warm-up pass.
        try:
            JOB_FLAG.touch()
        except OSError:
            pass

    from track_worker import drain, make_call

    import threading

    started = time.monotonic()
    first_claim = None

    def observe(job_id):
        nonlocal first_claim
        if job_id and first_claim is None:
            first_claim = time.monotonic() - started
        on_job(job_id)

    loaded = prepare_engines()
    print(f"process_queue: conteneur préparé en {time.monotonic() - started:.1f}s", flush=True)
    # A container is only woken when a job waits (site wake call, or the watchdog's peek): warm the
    # models right away, while the job is claimed and its audio downloads, not after the claim.
    warming = threading.Thread(target=warm_engines, args=(loaded,), daemon=True)
    warming.start()
    call, session = make_call(os.environ["SITE_URL"], os.environ["TRACK_WORKER_TOKEN"])
    with session:
        taken = drain(call, loaded, cache, time_budget=time_budget - (time.monotonic() - started),
                      warm=warming.join, idle_wait=idle_wait, **({"on_job": observe} if on_job else {}))
    elapsed = time.monotonic() - started
    # Idle time is shared when a subsequent call reuses this container.
    print(f"engine_v5 warm={int(idle_wait > 0)} jobs={taken} runtime_s={elapsed:.2f} "
          f"before_first_job_s={elapsed if first_claim is None else first_claim:.2f} "
          f"idle_window_s={idle_window} coût estimé L4 hors démarrage et attente finale "
          f"{elapsed * 0.00034632:.5f} USD", flush=True)
    return taken


# --- GPU dispatch -------------------------------------------------------------------------
#
# A GPU call can wait minutes for capacity ("waiting to be scheduled on [GPU_L4, ...]") while a
# job then takes ~18 s. One dispatcher (a small CPU function) launches the GPU call, watches it
# start, and moves the work to other GPU types after START_TIMEOUT seconds. A shared state
# (a Modal Dict) makes sure no second GPU call is launched while one waits or runs.

START_TIMEOUT = 20
PENDING_TTL = 180     # a call announced as waiting for longer is considered lost
RUNNING_TTL = 620     # process_queue's 600 s timeout, plus a margin
SECOND_CONTAINER_AFTER = 15  # a container busy this long is probably on a long job
JOB_FLAG = Path(os.getenv("TRACK_JOB_FLAG", "/tmp/songtosheet-job-waiting"))


def engine_busy(entry, now):
    """Why no new GPU call should start (a short reason), or None."""
    if not entry:
        return None
    since = now - entry.get("since", 0)
    if entry.get("state") == "pending" and since < PENDING_TTL:
        return f"un appel attend déjà un GPU depuis {since:.0f}s"
    if entry.get("state") == "running" and since < RUNNING_TTL:
        # The running container claims the next job itself, unless it is stuck on a long one.
        job_since = entry.get("job_since")
        if job_since is None or now - job_since < SECOND_CONTAINER_AFTER:
            return f"un conteneur tourne déjà ({entry.get('container', '?')})"
    return None


def update_engine(store, request, **fields):
    """Update the shared entry only while it still describes this container's call."""
    entry = store.get("engine") or {}
    if entry.get("request") == request:
        store["engine"] = {**entry, **fields}


def take_lock(state, now, owner, ttl=START_TIMEOUT + 15):
    """One dispatcher at a time; a lock older than ttl is stale and taken over."""
    try:
        if state.put("dispatch-lock", {"owner": owner, "at": now}, skip_if_exists=True):
            return True
    except TypeError:  # older Modal client without skip_if_exists
        pass
    lock = state.get("dispatch-lock")
    if lock and lock.get("owner") != owner and now - lock.get("at", 0) < ttl:
        return False
    state["dispatch-lock"] = {"owner": owner, "at": now}
    return True


def dispatch(state, spawn_main, spawn_fallback, *, idle_wait=0, clock=None, sleep=None, owner=None):
    """Launch process_queue unless one already waits or runs; fall back to other GPUs after
    START_TIMEOUT s without a start. spawn_*(idle_wait, spawned_at, request) -> call with
    .cancel(). Returns what happened, for the logs and the tests."""
    import time
    import uuid

    clock, sleep = clock or time.time, sleep or time.sleep
    owner = owner or uuid.uuid4().hex[:12]
    now = clock()
    if not take_lock(state, now, owner):
        return "skipped: un autre répartiteur est en cours"
    try:
        entry = state.get("engine")
        # Only a confirmed job may start a second GPU during a long transcription.
        if idle_wait and entry and entry.get("state") == "running" and now - entry.get("since", 0) < RUNNING_TTL:
            return "skipped: préchauffage inutile, GPU actif"
        reason = engine_busy(entry, now)
        if reason:
            return f"skipped: {reason}"
        spawned_at = now
        for attempt, spawn in (("main", spawn_main), ("fallback", spawn_fallback)):
            request = f"{owner}-{attempt}"
            state["engine"] = {"state": "pending", "since": clock(), "request": request, "gpus": attempt}
            call = spawn(idle_wait, spawned_at, request)
            deadline = clock() + START_TIMEOUT
            while clock() < deadline:
                if state.get(f"started:{request}"):
                    return f"started: {attempt} après {clock() - spawned_at:.0f}s"
                sleep(1)
            if state.get(f"started:{request}"):
                return f"started: {attempt} après {clock() - spawned_at:.0f}s"
            if attempt == "fallback":
                # Leave it queued at Modal: it starts as soon as one of these GPUs frees up.
                return f"waiting: aucun GPU après {clock() - spawned_at:.0f}s, appel de secours maintenu"
            try:
                call.cancel()
            except Exception as error:
                print(f"dispatch: annulation impossible : {error}", flush=True)
            if state.get(f"started:{request}"):  # it started while being cancelled: the job is retried
                print("dispatch: l'appel principal a démarré pendant son annulation", flush=True)
            print(f"dispatch: pas de GPU L4/A10G en {START_TIMEOUT}s, relance sur T4/A10G/L40S", flush=True)
    finally:
        try:
            if (state.get("dispatch-lock") or {}).get("owner") == owner:
                state.pop("dispatch-lock")
        except Exception:
            pass


def gpu_name():
    import subprocess

    try:
        result = subprocess.run(["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
                                capture_output=True, text=True, timeout=10)
        return result.stdout.strip().splitlines()[0] if result.stdout.strip() else "inconnu"
    except (OSError, subprocess.SubprocessError):
        return "inconnu"


def announce_start(state, request, spawned_at, clock=None):
    """Called first thing in the GPU container: mark the call started, log GPU, wait and container."""
    import time

    clock = clock or time.time
    now = clock()
    container = os.environ.get("MODAL_TASK_ID", "local")
    wait = now - spawned_at if spawned_at else None
    if request:
        state[f"started:{request}"] = now
    gpu = gpu_name()
    state["engine"] = {"state": "running", "since": now, "container": container, "gpu": gpu, "request": request}
    os.environ["TRACK_ENGINE_TAG"] = f"conteneur {container} · GPU {gpu}"
    print(f"process_queue: GPU attribué {gpu} · attente GPU "
          f"{'inconnue' if wait is None else f'{wait:.1f}s'} · conteneur {container} · appel {request or '-'}",
          flush=True)
    return container, gpu, wait
