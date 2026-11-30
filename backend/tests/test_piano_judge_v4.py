import numpy as np
import pretty_midi
import soundfile

import evaluate_piano_options as judge


def notes_of(rows):
    return [{"pitch": p, "start": s, "end": e, "velocity": 80} for p, s, e in rows]


def write_midi(path, rows):
    midi = pretty_midi.PrettyMIDI()
    piano = pretty_midi.Instrument(program=0)
    for pitch, start, end in rows:
        piano.notes.append(pretty_midi.Note(velocity=80, pitch=pitch, start=start, end=end))
    midi.instruments.append(piano)
    midi.write(str(path))


def test_reference_never_includes_the_model_a_version_comes_from():
    yourmt3, basic, solo = notes_of([(60, 0, .5)]), notes_of([(62, 0, .5)]), notes_of([(64, 0, .5)])
    references = {"yourmt3": yourmt3, "basic": basic, "solo": solo}
    sources = {"yourmt3": {"yourmt3"}, "arrangement": {"yourmt3", "solo"}, "solo": {"solo"}}
    assert judge.independent_reference(references, sources) == basic
    # Every model built a version: no model is a fair reference (the audio decomposition is used).
    assert judge.independent_reference(references, {**sources, "basic": {"basic"}}) is None
    # Unknown sources: assume the worst.
    assert judge.independent_reference(references, None) is None


def test_onset_f1_counts_one_to_one_matches_within_tolerance():
    heard = [0.0, .5, 1.0, 1.5]
    assert judge.onset_f1(heard, [0.02, .52, 1.03, 1.49]) == 1.0
    assert judge.onset_f1(heard, [0.0, .5]) == 2 * 1 * .5 / 1.5
    assert judge.onset_f1(heard, [0.3]) == 0.0
    assert judge.onset_f1([], [0.3]) is None


def test_melody_is_found_even_under_a_higher_accompaniment():
    # Ballads: the piano often plays above the voice; the sung G must still count.
    frames = 40
    reference = np.zeros((88, frames), dtype=np.float32)
    reference[55 - 21] = 1  # the voice sings G3
    under = np.zeros((88, frames), dtype=bool)
    under[[55 - 21, 64 - 21, 69 - 21]] = True  # G3 with an arpeggio above it
    missing = np.zeros((88, frames), dtype=bool)
    missing[[57 - 21, 64 - 21]] = True  # no G anywhere
    assert judge.melody_match(reference, under) == 1.0
    assert judge.melody_match(reference, missing) == 0.0


def test_playability_does_not_count_in_the_score_but_breaks_ties():
    faithful = {"melody": .8, "notes": .8, "harmony": .8, "bass": .8, "rhythm": .8}
    assert judge.fidelity({**faithful, "playability": 0.0}) == judge.fidelity({**faithful, "playability": 1.0})


def test_v4_ranks_the_version_matching_a_drum_free_source(tmp_path):
    rate = judge.RATE
    rows = [(60 + (0, 4, 7, 12)[i % 4], i * .4, i * .4 + .35) for i in range(16)]
    t = np.arange(int(rate * 6.6)) / rate
    music = np.zeros_like(t)
    for pitch, start, end in rows:
        f = 440 * 2 ** ((pitch - 69) / 12)
        # Piano-like: sharp attack, smooth decay (no click when the key is released).
        mask = t >= start
        music += mask * np.sin(2 * np.pi * f * t) * np.exp(-np.maximum(t - start, 0) * 9)
    rng = np.random.default_rng(0)
    drums = np.zeros_like(t)
    for start in np.arange(.2, 6.4, .2):  # off-beat noise bursts: the drums
        index = int(start * rate)
        drums[index:index + 800] += rng.normal(0, .6, 800)[: len(drums[index:index + 800])]
    mix, clean = tmp_path / "mix.wav", tmp_path / "clean.wav"
    soundfile.write(mix, (.2 * (music + drums)).astype("float32"), rate)
    soundfile.write(clean, (.2 * music).astype("float32"), rate)
    right, wrong = tmp_path / "right.mid", tmp_path / "wrong.mid"
    write_midi(right, rows)
    write_midi(wrong, [(p + 5, s + .2, e + .2) for p, s, e in rows])
    result = judge.recommend_v4(mix, {"right": right, "wrong": wrong}, stems=clean,
                                references={}, sources={"right": set(), "wrong": set()})
    assert result["version"] == 5 and result["recommended"] == "right"
    assert result["scores"]["right"] > result["scores"]["wrong"] + 15
    assert result["criteria"]["right"]["rhythm"] >= 80
    assert set(result["criteria"]["right"]) == {"melody", "notes", "harmony", "bass", "rhythm", "playability"}


def test_worker_writes_the_mix_without_drums(tmp_path):
    from track_worker import write_drumless

    rate = 44100
    for name, value in (("vocals", .1), ("bass", .2), ("other", .3), ("drums", .9)):
        soundfile.write(tmp_path / f"{name}.wav", np.full((rate, 2), value, dtype="float32"), rate)
    write_drumless(tmp_path, tmp_path / "drumless.wav")
    signal, written_rate = soundfile.read(tmp_path / "drumless.wav")
    assert written_rate == rate and np.allclose(signal, .6, atol=1e-4)


def test_drumless_keeps_the_guitar_and_piano_stems_of_the_six_stem_model(tmp_path):
    from track_worker import write_drumless

    rate = 44100
    for name, value in (("vocals", .1), ("bass", .1), ("other", .1), ("guitar", .2), ("piano", .1), ("drums", .9)):
        soundfile.write(tmp_path / f"{name}.wav", np.full((rate, 2), value, dtype="float32"), rate)
    write_drumless(tmp_path, tmp_path / "drumless.wav")
    signal, _ = soundfile.read(tmp_path / "drumless.wav")
    assert np.allclose(signal, .6, atol=1e-3)  # 16-bit wav rounding
