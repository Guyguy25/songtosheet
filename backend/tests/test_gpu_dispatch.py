import engine_cloud as cloud


class FakeDict(dict):
    def put(self, key, value, *, skip_if_exists=False):
        if skip_if_exists and key in self:
            return False
        self[key] = value
        return True


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


class Call:
    def __init__(self, log, name):
        self.log, self.name = log, name

    def cancel(self):
        self.log.append(("cancel", self.name))


def spawner(log, name, state=None, start_after=None, clock=None):
    def spawn(idle_wait, spawned_at, request):
        log.append((name, idle_wait, spawned_at, request))
        if start_after is not None:
            original = clock.sleep

            def sleep(seconds, request=request):
                original(seconds)
                if clock.now - spawned_at >= start_after:
                    state[f"started:{request}"] = clock.now
            clock.sleep = sleep
        return Call(log, name)
    return spawn


def test_starts_on_the_preferred_gpus_when_they_answer():
    state, clock, log = FakeDict(), Clock(), []
    outcome = cloud.dispatch(state, spawner(log, "main", state, 3, clock), spawner(log, "fallback"),
                             clock=clock, sleep=lambda s: clock.sleep(s), owner="a")
    assert outcome.startswith("started: main")
    assert [entry[0] for entry in log] == ["main"] and "dispatch-lock" not in state


def test_moves_to_other_gpus_after_20_seconds_without_a_start():
    state, clock, log = FakeDict(), Clock(), []
    outcome = cloud.dispatch(state, spawner(log, "main"), spawner(log, "fallback", state, 25, clock),
                             clock=clock, sleep=lambda s: clock.sleep(s), owner="a")
    names = [entry[0] for entry in log]
    assert names == ["main", "cancel", "fallback"]
    assert outcome.startswith("started: fallback")
    # The fallback keeps the original launch time: its log shows the whole wait.
    assert log[0][2] == log[2][2] == 1000.0


def test_never_launches_a_second_call_while_one_waits_for_a_gpu():
    state, clock, log = FakeDict(), Clock(), []
    state["engine"] = {"state": "pending", "since": clock.now - 10, "request": "x"}
    outcome = cloud.dispatch(state, spawner(log, "main"), spawner(log, "fallback"), clock=clock,
                             sleep=lambda s: clock.sleep(s), owner="b")
    assert outcome.startswith("skipped") and log == []


def test_a_running_container_takes_the_next_job_unless_stuck_on_a_long_one():
    now = 5000.0
    running = {"state": "running", "since": now - 100, "container": "ta-1", "job_since": None}
    assert cloud.engine_busy(running, now)
    assert cloud.engine_busy({**running, "job_since": now - 10}, now)
    assert cloud.engine_busy({**running, "job_since": now - 60}, now) is None
    assert cloud.engine_busy({"state": "pending", "since": now - 400}, now) is None  # lost call
    assert cloud.engine_busy({"state": "idle", "since": now}, now) is None


def test_only_confirmed_jobs_can_expand_a_busy_pool():
    state, clock, log = FakeDict(), Clock(), []
    state["engine"] = {"state": "running", "since": clock.now - 100, "job_since": clock.now - 30}
    def send(wait):
        return cloud.dispatch(state, spawner(log, "main", state, 3, clock), spawner(log, "fallback"),
                              idle_wait=wait, clock=clock, sleep=lambda s: clock.sleep(s), owner="warm")
    assert send(35).startswith("skipped") and not log
    assert send(0).startswith("started: main") and len(log) == 1


def test_two_dispatchers_at_once_launch_one_call():
    state, clock = FakeDict(), Clock()
    assert cloud.take_lock(state, clock.now, "a")
    assert not cloud.take_lock(state, clock.now + 1, "b")
    assert cloud.take_lock(state, clock.now + 60, "b")  # stale lock taken over


def test_container_announces_gpu_wait_and_container(monkeypatch, capsys):
    state = FakeDict()
    monkeypatch.setattr(cloud, "gpu_name", lambda: "NVIDIA L4")
    monkeypatch.setenv("MODAL_TASK_ID", "ta-42")
    container, gpu, wait = cloud.announce_start(state, "r1", 100.0, clock=lambda: 112.5)
    assert (container, gpu, wait) == ("ta-42", "NVIDIA L4", 12.5)
    assert state["started:r1"] == 112.5 and state["engine"]["state"] == "running"
    assert "GPU attribué NVIDIA L4 · attente GPU 12.5s · conteneur ta-42" in capsys.readouterr().out
    cloud.update_engine(state, "other", state="idle")
    assert state["engine"]["state"] == "running"  # another call's entry is left alone


def test_yourmt3_skips_its_warm_up_when_a_job_already_waits(isolated_job_flag, monkeypatch, capsys):
    import sys
    import types
    import threading

    import yourmt3_engine

    calls = []
    fake = types.ModuleType("mt3_infer")
    fake.transcribe = lambda *args, **kwargs: calls.append("load")
    monkeypatch.setitem(sys.modules, "mt3_infer", fake)
    monkeypatch.setattr(yourmt3_engine, "_LOCK", threading.Lock())
    monkeypatch.setattr(yourmt3_engine, "_bigger_batches", lambda: None)
    monkeypatch.setattr(yourmt3_engine, "run", lambda *args: calls.append("warm-up pass"))
    isolated_job_flag.touch()
    yourmt3_engine.preload("checkpoint", "cpu")
    assert calls == ["load"]
    assert "préchauffage sauté" in capsys.readouterr().err
