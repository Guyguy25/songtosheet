import numpy as np
import pretty_midi
import soundfile

import evaluate_guitar_options as judge


def write_midi(path, starts, pitch=52):
    midi = pretty_midi.PrettyMIDI()
    guitar = pretty_midi.Instrument(program=24)
    for start in starts:
        guitar.notes.append(pretty_midi.Note(velocity=80, pitch=pitch, start=start, end=start + .3))
    midi.instruments.append(guitar)
    midi.write(str(path))


def row(harmonic=.4, coverage=.9, agreement=.6, invalid=0):
    return {"notes": 10, "tab_attacks": 10, "invalid_fingerings": invalid, "model_agreement": agreement,
            "mix": {"coverage": coverage, "harmonic_support": harmonic, "unsupported_seconds": 0.0}}


def setup(tmp_path, monkeypatch, rows, heard):
    stems = tmp_path / "stems"
    stems.mkdir()
    soundfile.write(stems / "drumless.wav", np.zeros(22050, dtype="float32"), 22050)
    monkeypatch.setattr(judge, "evaluate", lambda *args, **kwargs: rows)
    monkeypatch.setattr(judge, "audio_evidence", lambda path: None)
    monkeypatch.setattr(judge, "heard_attacks", lambda path: heard)
    return stems


def test_v2_rhythm_tells_strummed_from_held_chords(tmp_path, monkeypatch):
    heard = [i * .25 for i in range(16)]  # the guitar strums every eighth note
    held, strummed = tmp_path / "held.mid", tmp_path / "rhythm.mid"
    write_midi(held, [0, 2])  # two held chords
    write_midi(strummed, heard)
    candidates = {"held-v1": {"midi": str(held)}, "rhythm-v1": {"midi": str(strummed)}}
    stems = setup(tmp_path, monkeypatch, {"held-v1": row(), "rhythm-v1": row()}, heard)
    result = judge.recommend_v2("mix.wav", candidates, prepared={"reference": None}, stems=stems)
    assert result["version"] == 2 and result["recommended"] == "rhythm-v1"
    assert result["criteria"]["rhythm-v1"]["rhythm"] == 100
    assert result["criteria"]["held-v1"]["rhythm"] < 25


def test_v2_note_by_note_share_never_clips_and_needs_the_guitar(tmp_path, monkeypatch):
    heard = [i * .25 for i in range(16)]
    path = tmp_path / "a.mid"
    write_midi(path, heard)
    candidates = {"original-v1": {"midi": str(path)}, "held-v1": {"midi": str(path)}}
    perfect = row(harmonic=1, coverage=1, agreement=1)
    stems = setup(tmp_path, monkeypatch, {"original-v1": perfect, "held-v1": perfect}, heard)
    loud = {"relative_rms": .3, "attack_coverage": .8}
    result = judge.recommend_v2("mix.wav", candidates, prepared={"reference": None}, stems=stems, guitar_evidence=loud)
    assert result["scores"] == {"original-v1": 100, "held-v1": 80}
    quiet = judge.recommend_v2("mix.wav", candidates, prepared={"reference": None}, stems=stems)
    # No guitar heard: equal versions, the easier voicing wins the tie.
    assert quiet["scores"] == {"original-v1": 80, "held-v1": 80} and quiet["recommended"] == "held-v1"


def test_without_stems_the_v1_judge_is_used(tmp_path, monkeypatch):
    monkeypatch.setattr(judge, "recommend_v1", lambda *args, **kwargs: {"version": 1})
    assert judge.recommend("mix.wav", {}, prepared={"reference": None})["version"] == 1
    assert judge.recommend("mix.wav", {}, prepared={"reference": None}, stems=tmp_path / "none")["version"] == 1


def test_onset_f1():
    assert judge.onset_f1([0, .5, 1], [0.05, .52, 1.08]) == 1.0
    assert judge.onset_f1([0, .5, 1, 1.5], [0, .5]) == 2 * .5 / 1.5
    assert judge.onset_f1([], [1]) is None


def write_score(path, beats, beat_type):
    path.write_text(f'<score-partwise><part id="P1"><measure number="1"><attributes><time>'
                    f'<beats>{beats}</beats><beat-type>{beat_type}</beat-type></time></attributes>'
                    f'</measure></part></score-partwise>')


def test_v2_penalises_a_version_barred_in_another_meter_than_the_song(tmp_path, monkeypatch):
    heard = [i * .21 for i in range(24)]
    path = tmp_path / "a.mid"
    write_midi(path, heard)
    compound, common = tmp_path / "six.musicxml", tmp_path / "four.musicxml"
    write_score(compound, 6, 8)
    write_score(common, 4, 4)
    candidates = {"original-v1": {"midi": str(path), "score": str(compound)},
                  "rhythm-v1": {"midi": str(path), "score": str(common)}}
    stems = setup(tmp_path, monkeypatch, {"original-v1": row(), "rhythm-v1": row()}, heard)
    result = judge.recommend_v2("mix.wav", candidates, prepared={"reference": None}, stems=stems, meter="6/8")
    assert result["recommended"] == "original-v1"
    assert result["criteria"]["original-v1"]["rhythm"] == 100
    assert result["criteria"]["rhythm-v1"]["rhythm"] == 60
    # In 4/4 (or unknown), the written meter changes nothing.
    plain = judge.recommend_v2("mix.wav", candidates, prepared={"reference": None}, stems=stems, meter="4/4")
    assert plain["scores"]["original-v1"] == plain["scores"]["rhythm-v1"]
