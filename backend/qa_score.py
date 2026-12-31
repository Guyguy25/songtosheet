"""One-off test on synthesized audio. No customer data or live job queue."""
import modal
from modal_app import engine
from pathlib import Path
import json
app = modal.App("tablurio-score-check")

@app.function(image=engine, gpu=["L4","A10G"], cpu=8, memory=16384, timeout=360, scaledown_window=2)
def play(full: bool):
    import base64, tempfile, wave, numpy as np
    from engine_cloud import prepare_engines
    from track_worker import run_job
    rate = 44100
    t = np.arange(rate*46)/rate
    pcm = np.zeros_like(t)
    for i, start in enumerate(np.arange(.1,45,.4)):
        freq = [110,164.81,220,261.63,329.63,261.63,220,164.81][i%8]
        s = t[int(start*rate):int((start+1.1)*rate)] - start
        pcm[int(start*rate):int((start+1.1)*rate)] += np.exp(-4*s)*sum(np.sin(2*np.pi*freq*h*s)/h**1.5 for h in range(1,7))
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/"tone.wav"
        with wave.open(str(path),"wb") as w:
            w.setparams((1,2,rate,0,"NONE","NONE"))
            w.writeframes((pcm*9500).astype("<i2").tobytes())
        out={}
        def call(action,**fields):
            if action=="read": return {"data":base64.b64encode(path.read_bytes()).decode()}
            if action in ("preview","finish"):
                if action=="finish" and not fields.get("ok"): raise RuntimeError(fields.get("error"))
                out.update(fields.get("exports",{}))
            return {}
        job=dict(id="aaaaaaaaaaaaaaaaaaaaaaaa",lease="qa",instrument="guitare",format="tablature",
                 isolated=False,title="Arpege QA",extension="wav",chunks=1,source_content="instrumental",capo=0)
        if full: job["variant"]="original-v1"
        else: job.update(preview_limit=30,guitar_goal="original")
        run_job(call,job,Path(d)/"cache",prepare_engines())
        assert out.get("tab") and out.get("musicxml") and out.get("mid"), list(out)
        return out

@app.local_entrypoint()
def main(full: bool=False):
    data=play.remote(full)
    print("SCORE QA", full, {k:len(v) for k,v in data.items()})
    Path("full.json" if full else "preview.json").write_text(json.dumps(data))
