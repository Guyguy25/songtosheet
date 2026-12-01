"""Evaluate guitar options against independent audio evidence."""

import argparse
import json
from pathlib import Path
from xml.etree import ElementTree as ET

import librosa
import numpy as np
from pretty_midi import PrettyMIDI


TUNING = (64, 59, 55, 50, 45, 40)
STEPS = dict(zip("CDEFGAB", (0, 2, 4, 5, 7, 9, 11)))


def audio_evidence(path):
    rate, hop = 22050, 512
    signal, _ = librosa.load(path, sr=rate, mono=True)
    harmonic = librosa.effects.harmonic(signal)
    chroma = librosa.feature.chroma_cqt(y=harmonic, sr=rate, hop_length=hop).T
    energy = librosa.feature.rms(y=harmonic, hop_length=hop)[0]
    frames = min(len(chroma), len(energy))
    chroma, energy = chroma[:frames], energy[:frames]
    chroma /= np.maximum(chroma.sum(axis=1, keepdims=True), 1e-9)
    audible = energy >= max(.001, np.percentile(energy, 90) * .08)
    return chroma, audible, hop / rate


def attack_alignment(audio, notes):
    from bisect import bisect_left
    from transcribe_track import guitar_attacks

    reference, _ = guitar_attacks(audio)
    starts = []
    for note in sorted(notes, key=lambda item: item.start):
        if not starts or note.start - starts[-1] > .045:
            starts.append(note.start)
    matched = 0
    cursor = 0
    for time in starts:
        cursor = bisect_left(reference, time - .09, lo=cursor)
        if cursor < len(reference) and reference[cursor] <= time + .09:
            matched += 1
            cursor += 1
    return {"matched_attacks": matched, "estimated_attacks": len(starts), "detected_attacks": len(reference)}


def score_fingering(score):
    root = ET.parse(score)
    capo = int(root.findtext(".//staff-details/capo", default="0"))
    attacks = []
    for note in root.findall(".//part/measure/note"):
        if note.find("pitch") is None:
            continue
        if not attacks or note.find("chord") is None:
            attacks.append([])
        pitch = 12 * (int(note.findtext("pitch/octave")) + 1)
        pitch += STEPS[note.findtext("pitch/step")] + int(note.findtext("pitch/alter", default="0"))
        string = int(note.findtext("notations/technical/string", default="0"))
        fret = int(note.findtext("notations/technical/fret", default="-1"))
        attacks[-1].append((pitch, string, fret))
    invalid = 0
    for attack in attacks:
        strings = {string for _, string, _ in attack}
        pressed = [fret for _, _, fret in attack if fret > 0]
        if len(strings) != len(attack) or (pressed and max(pressed) - min(pressed) > 5):
            invalid += 1
        elif any(not (1 <= string <= 6 and 0 <= fret <= 24 - capo and
                       pitch == TUNING[string - 1] + capo + fret) for pitch, string, fret in attack):
            invalid += 1
    return len(attacks), invalid


def score_meter(score):
    """The time signature written in a MusicXML score, as "6/8"."""
    time = ET.parse(score).find(".//part/measure/attributes/time")
    if time is None:
        return "4/4"
    return f"{time.findtext('beats', default='4')}/{time.findtext('beat-type', default='4')}"


# A version written in another meter than the one detected on the song (a 4/4 chord chart
# of a 6/8 song) has its bar lines at the wrong places, even when its attacks are on time.
METER_RHYTHM_FACTOR = .6
METER_PENALTY = .06


def meter_mismatch(files, meter):
    if not meter or meter == "4/4":
        return False
    try:
        return score_meter(files["score"]) != meter
    except (ET.ParseError, OSError):
        return False


def midi_support(evidence, notes):
    chroma, audible, step = evidence
    played = np.zeros(chroma.shape, dtype=bool)
    for note in notes:
        left = min(len(played), round(note.start / step))
        right = min(len(played), max(left + 1, round(note.end / step)))
        played[left:right, note.pitch % 12] = True
    used = played.any(axis=1)
    evaluated = audible & used
    if not np.any(audible) or not np.any(evaluated):
        return {"coverage": 0.0, "harmonic_support": None, "unsupported_seconds": 0.0}
    # Estimate how prominent the candidate's pitch classes are in the mix.
    # Subtract the expectation for equally many randomly chosen pitch classes.
    count = played[evaluated].sum(axis=1)
    observed = (chroma[evaluated] * played[evaluated]).sum(axis=1)
    relative = (observed - count / 12) / np.maximum(1 - count / 12, 1e-6)
    return {"coverage": round(float(evaluated.sum() / audible.sum()), 3),
            "harmonic_support": round(float(relative.mean()), 3),
            "unsupported_seconds": round(float((used & ~audible).sum() * step), 2)}


def learned_reference(audio):
    from basic_pitch.inference import predict
    from transcribe_track import load_note_model

    _, midi, _ = predict(audio, load_note_model())
    return [note for track in midi.instruments if not track.is_drum for note in track.notes]


def note_agreement(notes, reference, step, frames):
    if not reference:
        return None
    def active(events):
        pitches = np.zeros((frames, 12), dtype=bool)
        for note in events:
            first = max(0, round(note.start / step))
            last = min(frames, round(note.end / step))
            pitches[first:last, note.pitch % 12] = True
        return pitches
    expected, played = active(reference), active(notes)
    relevant = played & expected.any(axis=1, keepdims=True)
    if not relevant.any():
        return None
    return round(float((relevant & expected).sum() / relevant.sum()), 3)


def evaluate(mix, candidates, guitar=None, reference=None, evidence=None):
    evidence = audio_evidence(mix) if evidence is None else evidence
    stem = audio_evidence(guitar) if guitar else None
    report = {}
    for key, files in candidates.items():
        midi = PrettyMIDI(files["midi"])
        notes = [note for track in midi.instruments if not track.is_drum for note in track.notes]
        attacks, invalid = score_fingering(files["score"])
        row = {"notes": len(notes), "tab_attacks": attacks, "invalid_fingerings": invalid,
               "mix": midi_support(evidence, notes)}
        if reference is not None:
            row["model_agreement"] = note_agreement(notes, reference, evidence[2], len(evidence[0]))
        if key == "original" and stem is not None:
            row["guitar_stem"] = midi_support(stem, notes)
            row["guitar_stem"]["attacks"] = attack_alignment(guitar, notes)
        report[key] = row
    return report


def prepare_judge(mix):
    """The judge's analysis of the original audio alone, computable before any version exists."""
    try:
        reference = learned_reference(mix)
    except Exception as error:
        print(f"Référence indépendante Basic Pitch indisponible : {error}", flush=True)
        reference = None
    return {"reference": reference, "evidence": audio_evidence(mix)}


def recommend(mix, candidates, *, guitar_evidence=None, prepared=None, stems=None, meter=None):
    """Judge v2 when the Demucs stems are there (drum-free mix and guitar stem), else v1.

    meter: the time signature detected on the song ("6/8"), when it is known."""
    if stems is not None:
        try:
            result = recommend_v2(mix, candidates, guitar_evidence=guitar_evidence, prepared=prepared, stems=stems,
                                  meter=meter)
            if result:
                return result
        except Exception as error:
            print(f"Juge guitare v2 indisponible, v1 : {type(error).__name__}: {error}", flush=True)
    return recommend_v1(mix, candidates, guitar_evidence=guitar_evidence, prepared=prepared, meter=meter)


def recommend_v1(mix, candidates, *, guitar_evidence=None, prepared=None, meter=None):
    """Return a version key and bounded scores. Human votes can supersede this suggestion.

    prepared: prepare_judge(mix), when it was computed earlier."""
    prepared = prepared or prepare_judge(mix)
    report = evaluate(mix, candidates, reference=prepared["reference"], evidence=prepared["evidence"])
    guitar_evidence = guitar_evidence or {}
    guitar_support = guitar_evidence.get("relative_rms", 0)
    guitar_coverage = guitar_evidence.get("attack_coverage", 0)
    scores = {}
    for key, row in report.items():
        evidence = row["mix"]
        if not row["notes"] or evidence["harmonic_support"] is None:
            continue
        harmony = np.clip(evidence["harmonic_support"] * 1.6 + .12, 0, 1)
        agreement = row.get("model_agreement")
        agreement = harmony if agreement is None else agreement
        # Coverage is evaluated on audible parts. A sustained chord and its
        # rhythmic rendering receive the same harmonic credit.
        score = .43 * harmony + .28 * evidence["coverage"] + .21 * agreement
        score -= .25 * row["invalid_fingerings"] / max(1, row["tab_attacks"])
        score -= min(.16, .012 * evidence["unsupported_seconds"])
        if key == "original-v1":
            score += .24 * min(1, guitar_support / .18) * min(1, guitar_coverage / .55)
        if meter_mismatch(candidates[key], meter):
            score -= METER_PENALTY
        if key == "held-v1":
            score += .015  # Prefer the easier voicing when evidence is otherwise equal.
        scores[key] = round(100 * float(np.clip(score, 0, 1)))
    # Preserve the simplicity preference for a tie caused by rounding.
    preferred = max(scores, key=lambda key: (scores[key], key == "held-v1"), default=None)
    return {"version": 1, "recommended": preferred, "scores": scores}


# --- Judge v2 ------------------------------------------------------------------------
#
# Same ingredients as v1 (harmonic support, coverage, agreement with Basic Pitch, the
# "the guitar is really heard" signal for the note-by-note version, fingering penalties),
# three changes:
# - the harmony and the coverage are measured on the mix WITHOUT the drums (Demucs stems
#   already separated for the guitar transcription), so cymbals no longer blur the chords;
# - a rhythm criterion: share of the guitar's attacks (guitar stem, or the drum-free mix
#   when the guitar is faint) that the version plays, and of its attacks that are heard,
#   within 90 ms. It is what tells "Accords tenus" from "Rythmique" apart;
# - the score is a fidelity in 0-100 without clipping: the note-by-note bonus is a share of
#   the score (20 %) instead of points added on top (v1 often reached 100 by clipping).

V2_WEIGHTS = {"harmony": .36, "coverage": .22, "notes": .17, "rhythm": .25}
ONSET_TOLERANCE = .09


def onset_f1(heard, played, tolerance=ONSET_TOLERANCE):
    if not len(heard):
        return None
    if not len(played):
        return 0.0
    i = j = hits = 0
    while i < len(heard) and j < len(played):
        gap = played[j] - heard[i]
        if abs(gap) <= tolerance:
            hits, i, j = hits + 1, i + 1, j + 1
        elif gap < 0:
            j += 1
        else:
            i += 1
    precision, recall = hits / len(played), hits / len(heard)
    return 2 * precision * recall / max(precision + recall, 1e-8)


def attack_times(notes, merge=.045):
    times = []
    for start in sorted(note.start for note in notes):
        if not times or start - times[-1] > merge:
            times.append(start)
    return times


def heard_attacks(stems):
    """Attack times of the guitar stem when the guitar is clearly there, else of the drum-free mix."""
    from pathlib import Path

    stems = Path(stems)
    rate, hop = 22050, 512
    clean, _ = librosa.load(stems / "drumless.wav", sr=rate, mono=True)
    source = clean
    guitar_path = stems / "guitar.wav"
    if guitar_path.is_file():
        guitar, _ = librosa.load(guitar_path, sr=rate, mono=True)
        loud = float(np.sqrt(np.mean(clean ** 2))) or 1e-9
        if float(np.sqrt(np.mean(guitar ** 2))) / loud >= .25:
            source = guitar
    return list(librosa.onset.onset_detect(y=source, sr=rate, hop_length=hop, units="time"))


def recommend_v2(mix, candidates, *, guitar_evidence=None, prepared=None, stems=None, meter=None):
    from pathlib import Path

    stems = Path(stems)
    if not (stems / "drumless.wav").is_file():
        return None
    prepared = prepared or prepare_judge(mix)
    evidence = audio_evidence(stems / "drumless.wav")
    report = evaluate(mix, candidates, reference=prepared["reference"], evidence=evidence)
    heard = heard_attacks(stems)
    guitar_evidence = guitar_evidence or {}
    heard_guitar = min(1, guitar_evidence.get("relative_rms", 0) / .18) * min(1, guitar_evidence.get("attack_coverage", 0) / .55)
    table, scores = {}, {}
    for key, row in report.items():
        mixed = row["mix"]
        if not row["notes"] or mixed["harmonic_support"] is None:
            continue
        harmony = float(np.clip(mixed["harmonic_support"] * 1.6 + .12, 0, 1))
        values = {"harmony": harmony, "coverage": mixed["coverage"],
                  "notes": harmony if row.get("model_agreement") is None else row["model_agreement"]}
        midi = PrettyMIDI(candidates[key]["midi"])
        notes = [note for track in midi.instruments if not track.is_drum for note in track.notes]
        rhythm = onset_f1(heard, attack_times(notes))
        mismatch = meter_mismatch(candidates[key], meter)
        if rhythm is not None:
            values["rhythm"] = rhythm * (METER_RHYTHM_FACTOR if mismatch else 1)
        weight = sum(V2_WEIGHTS[name] for name in values)
        base = sum(V2_WEIGHTS[name] * value for name, value in values.items()) / weight
        base -= .25 * row["invalid_fingerings"] / max(1, row["tab_attacks"])
        base -= min(.16, .012 * mixed["unsupported_seconds"])
        if mismatch:
            base -= METER_PENALTY
        # The note-by-note version is the guitar itself when the guitar is clearly heard.
        score = .8 * base + (.2 * heard_guitar if key == "original-v1" else 0)
        table[key] = values
        scores[key] = round(100 * float(np.clip(score, 0, 1)))
    if len(scores) < 2:
        return None
    # Ties go to the easier voicing (held chords), as in v1.
    preferred = max(scores, key=lambda key: (scores[key], key == "held-v1"))
    return {"version": 2, "recommended": preferred, "scores": scores,
            "criteria": {key: {name: round(100 * value) for name, value in values.items()}
                         for key, values in table.items()}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mix", type=Path)
    parser.add_argument("candidates", type=Path, help="JSON mapping option names to MIDI and MusicXML paths")
    parser.add_argument("--guitar", type=Path, help="Optional isolated guitar for evaluating fidelity")
    args = parser.parse_args()
    manifest = json.loads(args.candidates.read_text(encoding="utf-8"))
    print(json.dumps(evaluate(args.mix, manifest, args.guitar), indent=2))


if __name__ == "__main__":
    main()
