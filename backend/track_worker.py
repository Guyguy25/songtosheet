"""Process SongToSheet beta jobs on a machine with the transcription models."""
import argparse
from dataclasses import dataclass
import base64
from hashlib import file_digest
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
import threading
import time
from importlib.util import find_spec
from pathlib import Path
from urllib.parse import urlparse

import requests

from timing import start_job, timed_call
from transcribe_track import AUDIO_FORMATS, load_note_model, run, transcribe
from score_pdf import render_pdf
from track_link import TrackLinkError, download_track, download_youtube, download_youtube_section
from tsumugi_engine import Tsumugi
from guitararranger_engine import GuitarArranger
from yourmt3_engine import YourMT3
from transkun_engine import Transkun
from preview_intro import inspect_audio, MAX_SHIFT


EXPORTS = {"musicxml": "score.musicxml", "tab": "tab.musicxml", "mid": "score.mid", "tabmid": "tab.mid"}
CHORD_EXPORTS = {"rhythmtab": "rhythm.musicxml", "rhythmmid": "rhythm.mid"}
REVIEW_TRACKS = ("original", "guitar", "vocals", "bass", "drums", "piano", "other")


def read_exports(folder, mapping):
    return {key: base64.b64encode((folder / name).read_bytes()).decode("ascii")
            for key, name in mapping.items() if (folder / name).is_file()}


# Whole songs (up to 10 minutes): the voice track must fit next to the score files
# (FULL_VOICE_LIMIT in base64, and 4 MB with the exports). It used to be always 24 kbit/s at 16 kHz,
# which cuts everything above 8 kHz: a muffled voice, far below the preview's 64 kbit/s at 24 kHz.
# Now the best step that fits the song's real length: a 3-4 min song keeps the preview's quality,
# only very long songs go lower.
FULL_SONG_SECONDS = 600
FULL_VOICE_LIMIT = 2_600_000
FULL_VOICE_STEPS = (("64k", "24000"), ("56k", "24000"), ("48k", "24000"), ("40k", "22050"),
                    ("32k", "22050"), ("24k", "16000"))
FULL_VOICE_BUDGET = 1_800_000  # raw bytes: below FULL_VOICE_LIMIT once in base64, room left for the exports


def full_voice_steps(duration):
    """Voice qualities to try for a whole song, best first, starting at the one that fits `duration`."""
    if not duration or duration <= 0:
        return FULL_VOICE_STEPS[-1:]
    kbps = FULL_VOICE_BUDGET * 8 / min(duration, FULL_SONG_SECONDS) / 1000
    fitting = [i for i, (bitrate, _) in enumerate(FULL_VOICE_STEPS) if int(bitrate[:-1]) <= kbps]
    return FULL_VOICE_STEPS[fitting[0] if fitting else len(FULL_VOICE_STEPS) - 1:]


def audio_seconds(path):
    try:
        import soundfile
        return soundfile.info(str(path)).duration
    except Exception:
        return 0


def encode_vocals(original, source, output, limit, bitrate="64k", rate="24000"):
    if not source.is_file():
        return
    import librosa
    import numpy as np

    # Analysis rate kept apart from `rate`, the output rate given to ffmpeg.
    voice, analysis_rate = librosa.load(source, sr=16000, mono=True)
    mix, _ = librosa.load(original, sr=analysis_rate, mono=True)
    frames = librosa.feature.rms(y=voice, frame_length=1600, hop_length=800)[0]
    threshold = max(.003, float(np.sqrt(np.mean(mix ** 2))) * .12)
    heard = int(np.count_nonzero(frames > threshold))
    if heard >= 8:
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(source),
             "-t", str(limit), "-map_metadata", "-1", "-ac", "1",
             "-ar", rate, "-b:a", bitrate, str(output)], timeout=60)
        print(f"voix isolée gardée : {output.stat().st_size // 1024} Ko, {heard} trames audibles", flush=True)
    else:
        print(f"voix isolée retirée : trop faible ({heard} trames audibles)", flush=True)


def write_drumless(folder, output):
    """Sum the Demucs stems other than the drums into one wav, for the judges.
    htdemucs: vocals, bass, other; htdemucs_6s adds guitar and piano."""
    import soundfile

    names = [path.stem for path in sorted(folder.glob("*.wav"))
             if path.stem in ("vocals", "bass", "other", "guitar", "piano")]
    if not {"vocals", "bass", "other"} <= set(names):
        return
    parts = [soundfile.read(folder / f"{name}.wav", dtype="float32", always_2d=True) for name in names]
    rate = parts[0][1]
    length = min(len(signal) for signal, _ in parts)
    soundfile.write(output, sum(signal[:length] for signal, _ in parts), rate)


def include_vocals(exports, vocals):
    if vocals.is_file():
        voice = base64.b64encode(vocals.read_bytes()).decode("ascii")
        if 0 < len(voice) <= 420_000 and sum(map(len, exports.values())) + len(voice) <= 4_000_000:
            exports["vocals"] = voice
        else:
            print(f"voix isolée non jointe : {len(voice)} caractères, exports trop lourds", flush=True)


def compare_versions(audio, data, directory, job, report, guitar_engine, solo_engine, piano_engine):
    from guitar_accompaniment import accompany

    exports = {}
    options = {}
    direct = None
    vocals = directory / "vocals.mp3"

    judge_stems = directory / "judge-stems"

    def prepare_vocals(original, stems):
        try:
            encode_vocals(original, stems / "vocals.wav", vocals, job["preview_limit"])
        except Exception as error:
            vocals.unlink(missing_ok=True)
            print(f"{job['id']}: piste voix indisponible : {type(error).__name__}", flush=True)
        if job.get("guitar_judge"):
            # The stems live in a temporary folder: keep what the judge needs (judge v2).
            try:
                judge_stems.mkdir(parents=True, exist_ok=True)
                write_drumless(stems, judge_stems / "drumless.wav")
                if (stems / "guitar.wav").is_file():
                    shutil.copyfile(stems / "guitar.wav", judge_stems / "guitar.wav")
            except Exception as error:
                print(f"{job['id']}: pistes du juge indisponibles : {type(error).__name__}", flush=True)

    def chords():
        # Runs on the full mix with YourMT3+, alongside the guitar transcription below.
        folder = directory / "chords"
        meta = accompany(audio, folder, job["title"], lambda _: None, piano_engine)
        return meta, folder, read_exports(folder, CHORD_EXPORTS | {"heldtab": "tab.musicxml", "heldmid": "score.mid"})

    pool = ThreadPoolExecutor(2)
    chords_future = pool.submit(chords)
    judge_future = None
    if job.get("guitar_judge"):
        # The judge's own analysis of the audio (Basic Pitch) needs no version: start it now.
        from evaluate_guitar_options import prepare_judge

        judge_future = pool.submit(timed_call("juge analyse audio", prepare_judge), audio)
    pool.shutdown(wait=False)
    try:
        result = transcribe(audio, "guitare", data, isolated=False, title=job["title"],
                            progress=report, guitar_engine=guitar_engine, guitar_solo=True,
                            solo_engine=solo_engine, has_voice=True, compare_solo=True,
                            review_audio=prepare_vocals if job.get("guitar_vocals") and job.get("preview_limit") else None)
        files = read_exports(result, EXPORTS)
        if {"musicxml", "mid", "tab", "tabmid"} <= files.keys():
            direct = json.loads((result / "notes.json").read_text(encoding="utf-8"))
            exports.update(files)
            options["original-v1"] = {"score": result / "tab.musicxml", "midi": result / "tab.mid"}
            if direct.get("solo_engine") == "guitararranger-v2":
                solo = read_exports(result / "solo", {"solotab": "tab.musicxml", "solomid": "tab.mid"})
                if len(solo) == 2:
                    exports.update(solo)
                    options["solo-v2"] = {"score": result / "solo" / "tab.musicxml", "midi": result / "solo" / "tab.mid"}
    except Exception as error:
        print(f"{job['id']}: relevé guitare indisponible : {error}", flush=True)

    chord = None
    try:
        chord, folder, chord_files = chords_future.result()
        if len(chord_files) != 4:
            raise ValueError("Les deux accompagnements n’ont pas été exportés.")
        exports.update(chord_files)
        options["held-v1"] = {"score": folder / "tab.musicxml", "midi": folder / "score.mid"}
        options["rhythm-v1"] = {"score": folder / "rhythm.musicxml", "midi": folder / "rhythm.mid"}
        if not direct:
            exports.update(musicxml=chord_files["heldtab"], mid=chord_files["heldmid"], tab=chord_files["heldtab"])
    except Exception as error:
        chord = None
        print(f"{job['id']}: accompagnements indisponibles : {error}", flush=True)
    meta = direct or chord
    if not meta:
        raise ValueError("Aucune note exploitable. Essaie une piste plus claire ou un autre morceau.")
    if sum(map(len, exports.values())) > 4_000_000:
        raise ValueError("Les exports dépassent la taille maximale. Essaie un extrait plus court.")
    include_vocals(exports, vocals)
    recommendation = None
    if job.get("guitar_judge") and len(options) >= 2:
        report("judge")
        try:
            from evaluate_guitar_options import recommend

            recommendation = timed_call("juge comparaison", recommend)(audio, options, guitar_evidence=(direct or {}).get("guitar_evidence"),
                                       prepared=judge_future.result() if judge_future else None,
                                       stems=judge_stems if (judge_stems / "drumless.wav").is_file() else None,
                                       meter=(direct or {}).get("meter"))
        except Exception as error:
            print(f"{job['id']}: recommandation automatique indisponible : {error}", flush=True)
    return meta, exports, recommendation


def publish_solo(call, identity, result, job, engine):
    folder = result / "solo"
    if not all((folder / filename).is_file() for filename in ("tab.musicxml", "tab.mid")):
        return
    title = f"{job['title']} – Guitare solo"
    try:
        exports = {kind: base64.b64encode((folder / filename).read_bytes()).decode("ascii")
                   for kind, filename in (("solotab", "tab.musicxml"), ("solomid", "tab.mid"))}
        if sum(map(len, exports.values())) > 4_000_000:
            raise ValueError("Tablature solo trop volumineuse.")
    except Exception as error:
        print(f"{job['id']}: arrangement solo indisponible : {error}", flush=True)
        return
    call("solo", **identity, exports=exports, solo_engine=engine)
    return folder, title


def encode_review_audio(original, stems, destination):
    destination.mkdir(exist_ok=True)
    for kind in REVIEW_TRACKS:
        source = original if kind == "original" else stems / f"{kind}.wav"
        if not source.is_file():
            continue
        output = destination / f"{kind}.mp3"
        try:
            run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(source),
                 "-map_metadata", "-1", "-ar", "32000", "-b:a", "64k", str(output)], timeout=60)
        except (OSError, ValueError, subprocess.TimeoutExpired) as error:
            output.unlink(missing_ok=True)
            print(f"Piste de diagnostic {kind} indisponible : {type(error).__name__}", flush=True)


def prepare_preview(audio, directory, limit, excerpt=None, allow_short_tail=False):
    input_options = ["-protocol_whitelist", "file", "-f", AUDIO_FORMATS[audio.suffix.lower()], "-i", str(audio)]
    duration = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "default=noprint_wrappers=1:nokey=1", *input_options], timeout=20))
    if not math.isfinite(duration) or duration < .5:
        raise ValueError("L’audio doit durer au moins 0,5 seconde.")
    seek = []
    if excerpt:
        start = excerpt["start_ms"] / 1000
        end = excerpt["end_ms"] / 1000
        if allow_short_tail and end > duration and duration-start >= .5:
            end = duration
        if end > duration + .1 or min(duration, end) - start < .5:
            raise ValueError("L’extrait dépasse la durée de l’audio ou dure moins de 0,5 seconde.")
        limit = min(limit, end - start, duration - start)
        duration = limit
        seek = ["-ss", str(start)]
    preview = directory / "preview.wav"
    run(["ffmpeg", "-nostdin", "-v", "error", *input_options, *seek, "-map", "0:a:0", "-t", str(limit),
         "-ar", "44100", "-ac", "2", str(preview)], timeout=45)
    return preview, duration


def attach_reference(metadata, audio, job):
    """Only the cut preview WAV, never the download or a full-song job."""
    if job.get("preview_limit") != 30 or audio.name != "preview.wav":
        return
    if not (job.get("guitar_compare") or job.get("piano_compare")):
        return
    try:
        output = audio.with_name("reference.mp3")
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(audio),
             "-t", "30", "-map_metadata", "-1", "-ac", "1", "-ar", "44100",
             "-b:a", "64k", str(output)], timeout=8)
        encoded = base64.b64encode(output.read_bytes()).decode("ascii")
        if len(encoded) <= 330000:
            metadata["reference_mp3"] = encoded
    except Exception as error:
        print(f"Preview reference unavailable: {type(error).__name__}", flush=True)


def smart_intro_enabled(job):
    excerpt = job.get('excerpt') or {}
    return (os.getenv('TRACK_SMART_INTRO', '1') != '0' and job.get('smart_intro') is True
            and job.get('preview_limit') == 30
            and excerpt.get('start_ms') == 0 and excerpt.get('end_ms') == 30000)


def fetch_audio(call, job, directory):
    started = time.monotonic()
    if job.get("youtube_id"):
        job["audio_trace"] = []
    try:
        if job.get("parallel_preview") and job.get("youtube_id") and job.get("preview_limit") == 30:
            import preview_transfer
            return preview_transfer.receive(job, directory, lambda: _fetch_audio(call, job, directory))
        return _fetch_audio(call, job, directory)
    finally:
        job["fetch_ms"] = round((time.monotonic() - started) * 1000)
        stats = job.get("audio_stats") or {}
        if stats.get("route") in ("reuse", "timeout", "unavailable"):
            job.setdefault("audio_trace", []).append(dict(method="transfer", ms=stats.get("handoff_ms", 0),
                error=None if stats["route"] == "reuse" else stats["route"]))


def _fetch_audio(call, job, directory):
    """Download or receive the job's audio into directory. Returns (audio, section)."""
    section = None
    if not job.get("force_full") and not job.get("skip_slow_section") and job.get("youtube_id") and job.get("preview_limit") and os.getenv("TRACK_YOUTUBE_SECTIONS", "1") != "0":
        # A preview needs only 30 s: fetch that part instead of the whole video.
        begin = (job.get("excerpt") or {}).get("start_ms", 0) / 1000
        stop = begin + job["preview_limit"]
        if job.get("excerpt"):
            stop = min(stop, job["excerpt"]["end_ms"] / 1000)
        extension = MAX_SHIFT if smart_intro_enabled(job) else 0
        section_started = time.monotonic()
        section = download_youtube_section(job["youtube_id"], directory, begin, stop + extension + .5, timeout=24, trace=job.get("audio_trace"))
        # A quick failure may be a short video. After a stall go straight to
        # the full-stream fallback, which also supports intro detection.
        if section is None and extension and time.monotonic() - section_started < 15:
            section = download_youtube_section(job["youtube_id"], directory, begin, stop + .5, timeout=18, trace=job.get("audio_trace"), method="short")
        if section is None:
            print(f"{job['id']}: extrait YouTube indisponible, téléchargement complet", flush=True)
    if section is not None:
        audio = section[0]
    elif job.get("youtube_id"):
        # A preview only needs its 30 s analysed: the light stream comes twice as fast.
        job.setdefault("audio_stats", {"route":"local"})["full"] = True
        audio = download_youtube(job["youtube_id"], directory, light=bool(job.get("preview_limit")), trace=job.get("audio_trace"))
    elif job.get("audio_url"):
        audio = download_track(job["audio_url"], directory)
    else:
        audio = directory / f"input.{job['extension']}"
        with audio.open("wb") as file:
            for index in range(job["chunks"]):
                chunk = call("read", id=job["id"], lease=job["lease"], index=index)
                file.write(base64.b64decode(chunk["data"], validate=True))
    return audio, section


def generate_variant(audio, data, result, job, report, engines, review_audio=None):
    """The whole song for one paid version ("Générer la suite"): only what that version needs
    is computed. Writes score/tab MusicXML and MIDI into result; returns (result, meta)."""
    import shutil

    variant = job.get("variant")
    result.mkdir(parents=True, exist_ok=True)

    def keep(score, midi):
        for name, source in (("score.musicxml", score), ("tab.musicxml", score), ("score.mid", midi), ("tab.mid", midi)):
            shutil.copyfile(source, result / name)

    if job["instrument"] == "piano":
        from piano_comparison import generate

        (result.parent / "piano").mkdir(parents=True, exist_ok=True)
        duration, variants, _ = generate(audio, result.parent / "piano", job["title"], report, engines.piano,
                                         solo_engine=engines.solo_piano, judge=False)
        if variant not in variants and job.get("flexible_variant") and variants:
            # Admin direct whole song: the preferred version, else the closest one produced.
            variant = next(key for key in ("yourmt3", "arrangement", "solo", "playable", *variants) if key in variants)
        if variant not in variants:
            raise ValueError("Cette version n’est pas disponible pour ce morceau. Choisis-en une autre.")
        score, midi, count = variants[variant]
        keep(score, midi)
        for name in ("tab.musicxml", "tab.mid"):
            (result / name).unlink()
        return result, {"duration": duration, "notes": count}
    if variant in ("held-v1", "rhythm-v1"):
        from guitar_accompaniment import accompany

        folder = result.parent / "chords"
        meta = accompany(audio, folder, job["title"], report, engines.piano)
        held = variant == "held-v1"
        keep(folder / ("tab.musicxml" if held else "rhythm.musicxml"), folder / ("score.mid" if held else "rhythm.mid"))
        return result, meta
    if variant in ("original-v1", "solo-v2"):
        solo = variant == "solo-v2"
        transcribed = transcribe(audio, "guitare", data, isolated=False, title=job["title"], progress=report,
                                 guitar_engine=engines.guitar, guitar_solo=solo, solo_engine=engines.solo,
                                 has_voice=job.get("source_content") != "instrumental", compare_solo=solo,
                                 review_audio=review_audio)
        meta = json.loads((transcribed / "notes.json").read_text(encoding="utf-8"))
        folder = transcribed / "solo" if solo else transcribed
        if solo and job.get("flexible_variant") and not (folder / "tab.musicxml").is_file():
            folder = transcribed
        if not (folder / "tab.musicxml").is_file():
            raise ValueError("Cette version n’est pas disponible pour ce morceau. Choisis-en une autre.")
        keep(folder / "tab.musicxml", folder / "tab.mid")
        return result, meta
    raise ValueError("Cette version n’est pas disponible pour ce morceau. Choisis-en une autre.")


@dataclass
class PendingAudio:
    future: object
    join: object

    def result(self):
        return self.future.result()

    def wait_models(self):
        if self.join is not None:
            ready, self.join = self.join, None
            ready()


def process_job(call, job, data, guitar_engine=None, solo_engine=None, piano_engine=None, solo_piano_engine=None,
                fetched=None):
    """fetched: optional Future of fetch_audio, started earlier (e.g. during the model warm-up)."""
    identity = {"id": job["id"], "lease": job["lease"]}
    job_started = time.monotonic()
    start_job()
    direct_published = False

    snapshot_pending = bool(job.get("youtube_id"))

    def report(stage):
        nonlocal snapshot_pending
        print(f"{job['id']}: étape {stage} à {time.monotonic() - job_started:.1f}s", flush=True)
        try:
            snapshot = {}
            if snapshot_pending:
                snapshot = dict(audio_trace=job.get("audio_trace", [])[:16], audio_stats=job.get("audio_stats") or {},
                                fetch_ms=job.get("fetch_ms"), audio_phase="transcribe")
            call("progress", **identity, stage=stage, **snapshot)
            snapshot_pending = False
        except requests.RequestException:
            print(f"{job['id']}: étape {stage} non publiée", flush=True)

    try:
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            audio, section = (fetched.result() if fetched is not None
                              else fetch_audio(call, job, directory))
            job["audio_phase"] = "prepare"
            capo = job.get("capo", 0)
            review = directory / "review"
            source_duration = None
            audio_hash = None
            if job.get("guitar_compare") and not (job.get("youtube_id") or job.get("audio_url")):
                with audio.open("rb") as stream:
                    audio_hash = file_digest(stream, "sha256").hexdigest()
            print(f"{job['id']}: audio récupéré à {time.monotonic() - job_started:.1f}s", flush=True)
            preview_metadata = {"fetch_ms": job.get("fetch_ms")}
            if job.get("audio_stats"):
                preview_metadata["audio_stats"] = job["audio_stats"]
            selected_excerpt = job.get('excerpt')
            if smart_intro_enabled(job):
                offset = inspect_audio(audio)
                if offset:
                    begin_ms = round(offset * 1000)
                    selected_excerpt = {'start_ms': begin_ms, 'end_ms': begin_ms + 30000}
                    preview_metadata['effective_excerpt'] = selected_excerpt
                    print(f"{job['id']}: intro décalée de {offset:.3f}s", flush=True)
            if section is not None:
                excerpt = selected_excerpt
                limit = job["preview_limit"]
                if excerpt:
                    limit = min(limit, (excerpt["end_ms"] - excerpt["start_ms"]) / 1000)
                # A downloaded section already starts at the user's chosen offset.
                relative = excerpt if 'effective_excerpt' in preview_metadata else None
                audio, _ = prepare_preview(audio, directory, limit, relative)
                source_duration = limit if excerpt else max(section[1], limit)
            elif job.get("preview_limit"):
                audio, source_duration = prepare_preview(audio, directory, job["preview_limit"], selected_excerpt, allow_short_tail=bool(job.get("youtube_id")))

            if job.get("preview_limit"):
                job["audio_phase"] = "transcribe"
                attach_reference(preview_metadata, audio, job)

            # Probing, intro detection and cutting use no models. Let them
            # overlap the cold start, but always join before inference.
            if isinstance(fetched, PendingAudio):
                fetched.wait_models()

            if job.get("variant") not in (None, "default") and not job.get("preview_limit"):
                # "Générer la suite": the whole song for the version the person paid for.
                # The isolated voice to play along, when the preview of this song had one.
                vocals = directory / "full-vocals.mp3"
                voice_checked = []
                voice_steps = []

                def keep_voice(original, stems):
                    voice_checked.append((original, stems))
                    voice_steps[:] = full_voice_steps(audio_seconds(stems / "vocals.wav"))
                    try:
                        encode_vocals(original, stems / "vocals.wav", vocals, FULL_SONG_SECONDS, *voice_steps[0])
                        print(f"{job['id']}: voix du morceau entier en {voice_steps[0][0]} / {voice_steps[0][1]} Hz", flush=True)
                    except Exception as error:
                        vocals.unlink(missing_ok=True)
                        print(f"{job['id']}: piste voix indisponible : {type(error).__name__}", flush=True)

                want_voice = bool(job.get("full_vocals"))
                folder, meta = generate_variant(audio, data, directory / "full", job, report,
                                                Engines(guitar_engine, solo_engine, piano_engine, solo_piano_engine),
                                                review_audio=keep_voice if want_voice else None)
                if want_voice and not voice_checked:
                    # Versions built without stem separation (chords, piano): separate the voice only.
                    try:
                        from stem_separation import separate

                        separate("htdemucs", audio, directory, two_stems="vocals", timeout=240)
                        keep_voice(audio, directory / "htdemucs" / audio.stem)
                    except Exception as error:
                        print(f"{job['id']}: piste voix indisponible : {type(error).__name__}", flush=True)
                exports = read_exports(folder, EXPORTS)
                # Too big next to the exports: one quality step lower, until it fits (or no voice).
                for step in ([None] + list(voice_steps[1:])) if vocals.is_file() else []:
                    if step:
                        try:
                            original, stems = voice_checked[-1]
                            encode_vocals(original, stems / "vocals.wav", vocals, FULL_SONG_SECONDS, *step)
                        except Exception:
                            break
                    voice = base64.b64encode(vocals.read_bytes()).decode("ascii") if vocals.is_file() else ""
                    if voice and len(voice) <= FULL_VOICE_LIMIT and sum(map(len, exports.values())) + len(voice) <= 4_000_000:
                        exports["vocals"] = voice
                        break
                count = meta["notes"] if isinstance(meta["notes"], int) else len(meta["notes"])
                call("preview", **identity, **preview_metadata, duration=meta["duration"], preview_duration=meta["duration"],
                     note_count=count, exports=exports, engine=meta.get("engine"))
                direct_published = True
                payload = {"ok": True, "preview": True, "exports": {}}
                pdf = directory / "pdf.pdf"
                try:
                    capo_value = job.get("capo") if isinstance(job.get("capo"), int) else 0
                    render_pdf(folder, job["title"], job["instrument"], job.get("format", "partition"), pdf, capo=capo_value)
                    encoded = base64.b64encode(pdf.read_bytes()).decode("ascii")
                    if len(encoded) > 4_000_000:
                        raise ValueError("PDF trop volumineux.")
                    payload["exports"]["pdf"] = encoded
                except Exception as error:
                    print(f"{job['id']}: pdf : {error}", flush=True)
                    payload["pdf_error"] = True
                print(f"{job['id']}: morceau complet ({job['variant']}) en {time.monotonic() - job_started:.1f}s", flush=True)
                return send_finish(call, identity, payload, job)

            if job.get("piano_compare"):
                from piano_comparison import EXPORTS as PIANO_EXPORTS, generate

                vocals = directory / "piano-vocals.mp3"
                drumless = directory / "piano-drumless.wav"
                separation = None
                if job.get("piano_vocals"):
                    report("isolate")

                    def separate():
                        try:
                            from stem_separation import separate

                            # All four stems (same Demucs pass as two stems): the voice for the
                            # player, and the mix without drums for the judge.
                            folder = separate("htdemucs", audio, directory, timeout=110)
                            write_drumless(folder, drumless)
                            encode_vocals(audio, folder / "vocals.wav", vocals, job["preview_limit"])
                        except Exception as error:
                            vocals.unlink(missing_ok=True)
                            print(f"{job['id']}: piste voix piano indisponible : {error}", flush=True)

                    # The voice is only needed by the judge: separate it while the notes are transcribed.
                    separation = threading.Thread(target=separate, daemon=True)
                    separation.start()
                duration, variants, recommendation = generate(
                    audio, directory, job["title"], report, piano_engine, vocals=vocals,
                    solo_engine=solo_piano_engine, wait_vocals=separation.join if separation else None,
                    drumless=drumless)
                primary = recommendation["recommended"] if recommendation else next(iter(variants))
                score, midi, count = variants[primary]
                exports = {}
                for key, (xml, mid, _) in variants.items():
                    score_key, midi_key = PIANO_EXPORTS[key]
                    exports.update(read_exports(directory, {score_key: xml.name, midi_key: mid.name}))
                score_key, midi_key = PIANO_EXPORTS[primary]
                exports.update(musicxml=exports[score_key], mid=exports[midi_key])
                if sum(map(len, exports.values())) > 4_000_000:
                    raise ValueError("Les exports dépassent la taille maximale. Essaie un extrait plus court.")
                include_vocals(exports, vocals)
                call("preview", **identity, **preview_metadata, duration=source_duration or duration,
                     preview_duration=duration, note_count=count, exports=exports,
                     engine="yourmt3-plus-moe-nops" if piano_engine is not None else "basic-pitch-0.4.0",
                     piano_primary=primary, piano_recommendation=recommendation)
                direct_published = True
                payload = {"ok": True, "preview": True, "exports": {}}
                send_finish(call, identity, payload, job)
                print(f"{job['id']}: comparatif piano terminé ({len(variants)} versions, {primary}) "
                      f"en {time.monotonic() - job_started:.1f}s", flush=True)
                return

            if job.get("guitar_compare"):
                meta, exports, recommendation = compare_versions(audio, data, directory, job, report, guitar_engine, solo_engine, piano_engine)
                call("preview", **identity, **preview_metadata, duration=source_duration or meta["duration"],
                     preview_duration=meta["duration"], note_count=len(meta["notes"]), exports=exports,
                     diagnostic=meta.get("diagnostic"), engine=meta.get("engine"),
                     solo_engine=meta.get("solo_engine"), audio_hash=audio_hash, recommendation=recommendation)
                send_finish(call, identity, {"ok": True, "preview": True, "exports": {}}, job)
                return

            def publish_direct(result, meta):
                nonlocal direct_published
                exports = {
                    key: base64.b64encode((result / filename).read_bytes()).decode("ascii")
                    for key, filename in (EXPORTS | CHORD_EXPORTS).items() if (result / filename).is_file()
                }
                if sum(map(len, exports.values())) > 4_000_000:
                    raise ValueError("Les exports dépassent la taille maximale. Essaie un extrait plus court.")
                call("preview", **identity, **preview_metadata, duration=source_duration or meta["duration"],
                     preview_duration=meta["duration"], note_count=len(meta["notes"]), exports=exports,
                     diagnostic=meta.get("diagnostic"), resolved_capo=meta.get("resolved_capo", capo),
                     engine=meta.get("engine"))
                direct_published = True
                print(f"{job['id']}: relevé disponible", flush=True)

            goal = job.get("guitar_goal")
            if goal == "chords":
                from guitar_accompaniment import accompany

                result = directory / "chords"
                meta = accompany(audio, result, job["title"], report, piano_engine)
                publish_direct(result, meta)
                send_finish(call, identity, {"ok": True, "preview": True, "exports": {}}, job)
                return
            started = time.monotonic()
            result = transcribe(audio, job["instrument"], data, isolated=job["isolated"], title=job["title"],
                                capo=capo, progress=report,
                                guitar_engine=guitar_engine, guitar_solo=goal != "original",
                                solo_engine=solo_engine, on_direct=publish_direct, piano_engine=piano_engine,
                                has_voice=job.get("source_content") != "instrumental",
                                review_audio=(lambda original, stems: encode_review_audio(original, stems, review))
                                if job.get("review_audio") else None)
            meta = json.loads((result / "notes.json").read_text(encoding="utf-8"))
            resolved_capo = meta.get("resolved_capo", capo)
            solo = publish_solo(call, identity, result, job, meta.get("solo_engine"))
            print(f"{job['id']}: calcul {time.monotonic() - started:.2f}s pour {meta['duration']:.2f}s audio", flush=True)
            payload = {"ok": True, "preview": True, "exports": {}}
            pdfs = [] if job.get("preview_limit") else [("pdf", result, job["title"], job.get("format", "partition"))]
            if solo and pdfs:
                pdfs.append(("solopdf", *solo, "tablature"))
            for kind, folder, title, format_ in pdfs:
                pdf = directory / f"{kind}.pdf"
                try:
                    render_pdf(folder, title, job["instrument"], format_, pdf, capo=resolved_capo)
                    encoded = base64.b64encode(pdf.read_bytes()).decode("ascii")
                    if sum(map(len, payload["exports"].values())) + len(encoded) > 4_000_000:
                        raise ValueError("PDF trop volumineux.")
                    payload["exports"][kind] = encoded
                except Exception as error:
                    print(f"{job['id']}: {kind} : {error}", flush=True)
                    if kind == "pdf":
                        payload["pdf_error"] = True
            for path in review.glob("*.mp3"):
                data64 = base64.b64encode(path.read_bytes()).decode("ascii")
                try:
                    call("review_audio", **identity, kind=path.stem, data=data64)
                except requests.RequestException:
                    print(f"{job['id']}: piste de diagnostic {path.stem} non publiée", flush=True)
    except requests.RequestException:
        raise  # The lease lets another attempt recover after a connection failure.
    except Exception as error:
        print(f"{job['id']}: {error}", flush=True)
        message = "La transcription a échoué. Essaie un audio valide ou une piste plus claire."
        if isinstance(error, TrackLinkError) or str(error).startswith(("L’audio doit durer", "L’audio dépasse", "Aucune note exploitable", "Les exports dépassent", "Les accords sont trop incertains", "Le moteur d’accompagnement")):
            message = str(error)
        payload = ({"ok": True, "preview": True, "exports": {}, "pdf_error": not job.get("preview_limit")}
                   if direct_published else
                   {"ok": False, "error": message, "error_detail": f"{type(error).__name__}: {error}"[:500]})
    send_finish(call, identity, payload, job)


def send_finish(call, identity, payload, job):
    if job.get("youtube_id"):
        payload["audio_phase"] = job.get("audio_phase", "fetch")
        payload["audio_trace"] = job.get("audio_trace", [])[:16]
        payload["audio_stats"] = job.get("audio_stats") or {}
        payload["fetch_ms"] = job.get("fetch_ms")
    for attempt in range(3):
        try:
            call("finish", **identity, **payload)
            print(f"{job['id']}: {'terminé' if payload['ok'] else 'échec'}", flush=True)
            return
        except requests.HTTPError as error:
            if error.response.status_code == 409:
                return  # Already committed, or this worker no longer owns the lease.
            if error.response.status_code < 500 or attempt == 2:
                raise
        except requests.RequestException:
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def _warm(engine):
    try:
        engine.warm()
    except Exception as error:
        print(f"Préchargement de {type(engine).__name__} impossible : {error}", flush=True)


@dataclass
class Engines:
    guitar: object = None
    solo: object = None
    piano: object = None
    solo_piano: object = None


def load_engines(piano_only=False):
    """Read the engines configured in the environment (TRACK_* variables)."""
    try:
        solo_piano = Transkun.from_env()
    except (OSError, ValueError) as error:
        print(f"Transkun indisponible : {error}", flush=True)
        solo_piano = None
    return Engines(None if piano_only else Tsumugi.from_env(), None if piano_only else GuitarArranger.from_env(),
                   YourMT3.from_env(), solo_piano)


def claim_payload(engines, guided_guitar_only=False, piano_only=False):
    """What this worker can process, sent with every claim."""
    youtube = find_spec("yt_dlp") is not None and find_spec("yt_dlp_ejs") is not None and shutil.which("node") is not None
    piano = engines.piano is not None
    guitar = engines.guitar is not None and engines.solo is not None
    return dict(pipeline_version=2, engine_revision=5, pdf=True, links=True, youtube=youtube, capo=True, auto_capo=True,
                guitar_goals=True, guitar_chords=piano, guitar_compare=piano and guitar,
                guitar_judge=True, guitar_vocals=True, guided_guitar_only=guided_guitar_only,
                piano_only=piano_only, piano_compare=piano, piano_playable=piano,
                piano_judge_version=5 if piano else None,
                piano_vocals=piano and find_spec("demucs") is not None,
                excerpts=True, preview=piano_only or guitar)


def make_call(url, token):
    """Return (call, session): call(action, **fields) posts to the site's worker API."""
    session = requests.Session()
    session.headers["Authorization"] = f"Bearer {token}"

    def call(action, **fields):
        if action == "preview" and "reference_mp3" in fields and sum(map(len, fields.get("exports", {}).values())) > 3700000:
            fields.pop("reference_mp3")
        # A progress update is best-effort. Publishing the same preview under
        # the same lease is idempotent, unlike acquiring a job.
        for attempt in range(2):
            try:
                response = session.post(url.rstrip("/") + "/api/track",
                                        json={"action": action, **fields},
                                        timeout=3 if action == "progress" else 30, allow_redirects=False)
                response.raise_for_status()
                return response.json()
            except requests.RequestException as error:
                if (action != "preview" or attempt or
                        (error.response is not None and error.response.status_code < 500)):
                    raise
                time.sleep(.5)
    return call, session


def run_job(call, job, cache, engines, fetched=None):
    process_job(call, job, cache, engines.guitar, engines.solo, engines.piano, engines.solo_piano,
                **({"fetched": fetched} if fetched is not None else {}))


JOB_LIMIT_SECONDS = 300  # the site's processing deadline per job


def drain(call, engines, cache, *, max_jobs=50, time_budget=None, guided_guitar_only=False, piano_only=False,
          warm=None, idle_wait=0, poll_seconds=2, on_job=None):
    """Process queued jobs until the queue is empty (cloud mode). Returns how many were taken.

    warm: optional slow model warm-up, run only once a job is claimed, while that
    job's audio downloads in the background (an empty queue never pays for it).

    idle_wait: seconds to keep asking for a first job when the queue is empty (the engine
    was woken early, after excerpt confirmation, so the job arrives a few seconds later).

    time_budget: seconds the container may still run; no job is claimed unless a full
    JOB_LIMIT_SECONDS remains.  A failing job does not stop the others; a connection
    error to the site propagates."""
    payload = claim_payload(engines, guided_guitar_only, piano_only)
    started = time.monotonic()
    done = 0
    while done < max_jobs:
        if time_budget is not None and time.monotonic() - started > time_budget - JOB_LIMIT_SECONDS:
            break
        asked = time.monotonic()
        job = call("claim", **payload)["job"]
        if not job:
            if done == 0 and time.monotonic() - started < idle_wait:
                time.sleep(poll_seconds)
                continue
            break
        done += 1
        job_started = time.monotonic()
        # A real job waits: the YourMT3+ process skips its warm-up pass (see yourmt3_engine).
        try:
            Path(os.getenv("TRACK_JOB_FLAG", "/tmp/songtosheet-job-waiting")).touch()
        except OSError:
            pass
        if on_job is not None:
            on_job(job.get("id"))
        tag = os.environ.get("TRACK_ENGINE_TAG")
        print(f"{job.get('id')}: prise en charge en {job_started - asked:.1f}s "
              f"({job_started - started:.1f}s après le début de la file){f' · {tag}' if tag else ''}", flush=True)
        if job.get("instrument") == "piano" and engines.solo_piano is not None:
            _warm(engines.solo_piano)  # Transkun loads in its own process while the audio downloads
        try:
            if warm is not None:
                with tempfile.TemporaryDirectory() as fetch_folder, ThreadPoolExecutor(1) as pool:
                    fetched = pool.submit(fetch_audio, call, job, Path(fetch_folder))
                    warm, ready = None, warm
                    # run_drain has already started loading on another thread.
                    # Join on early failures too, before another job can use it.
                    pending = PendingAudio(fetched, ready)
                    try:
                        run_job(call, job, cache, engines, pending)
                    finally:
                        pending.wait_models()
            else:
                run_job(call, job, cache, engines)
        except requests.RequestException:
            raise
        except Exception as error:
            print(f"{job.get('id')}: traitement interrompu : {error}", flush=True)
        print(f"{job.get('id')}: durée de traitement {time.monotonic() - job_started:.1f}s", flush=True)
        if on_job is not None:
            on_job(None)
    return done


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("cache", type=Path)
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--guided-guitar-only", action="store_true")
    parser.add_argument("--piano-only", action="store_true")
    args = parser.parse_args()
    token = os.environ.get("TRACK_WORKER_TOKEN")
    url = urlparse(args.url)
    if not token or not (url.scheme == "https" or (url.scheme == "http" and url.hostname in ("127.0.0.1", "localhost"))):
        parser.error("Configure TRACK_WORKER_TOKEN et une URL HTTPS ou locale.")

    if args.guided_guitar_only and args.piano_only:
        parser.error("Choisis un seul mode de traitement spécialisé.")
    engines = load_engines(args.piano_only)
    if args.piano_only and engines.piano is None:
        parser.error("Configure YourMT3+ pour le comparatif piano.")
    call, session = make_call(args.url, token)
    with session:
        if not args.once and not args.guided_guitar_only:
            load_note_model()
        # Load the piano models now rather than during the first user's job.
        for engine in (engines.piano, engines.solo_piano):
            if engine is not None and not args.once:
                threading.Thread(target=lambda engine=engine: _warm(engine), daemon=True).start()
        print(f"Moteur de transcription prêt. Piano : {'YourMT3+' if engines.piano else 'Basic Pitch'}"
              f"{' + Transkun' if engines.solo_piano else ''}.", flush=True)
        payload = claim_payload(engines, args.guided_guitar_only, args.piano_only)
        connected = False
        while True:
            try:
                job = call("claim", **payload)["job"]
                if not connected:
                    print("Connexion à la file de transcription confirmée.", flush=True)
                    connected = True
                if job:
                    run_job(call, job, args.cache, engines)
                if args.once:
                    return
                if not job:
                    time.sleep(5)
            except requests.RequestException as error:
                if args.once:
                    raise
                print(f"Connexion au site indisponible : {error}", flush=True)
                time.sleep(30)


if __name__ == "__main__":
    main()
