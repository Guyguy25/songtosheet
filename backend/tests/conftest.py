import pytest


@pytest.fixture(autouse=True)
def isolated_job_flag(tmp_path, monkeypatch):
    """Each test gets its own 'a job waits' flag (never the shared /tmp one)."""
    flag = tmp_path / "job-waiting"
    monkeypatch.setenv("TRACK_JOB_FLAG", str(flag))
    try:
        import engine_cloud

        monkeypatch.setattr(engine_cloud, "JOB_FLAG", flag)
    except ImportError:
        pass
    return flag
