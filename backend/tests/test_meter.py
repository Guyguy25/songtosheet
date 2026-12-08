from xml.etree import ElementTree as ET

from guitar_tab import arrange, write_tab
from meter import detect_meter
from transcribe_track import TUNINGS


def note(pitch, start, length=.3):
    return {"pitch": pitch, "start": start, "end": start + length, "velocity": 90}


def nothing_else_matters(eighth=60 / 142.4, bars=16):
    """Open E arpeggio in 6/8: low E on the downbeat, five open strings after."""
    pattern = (40, 55, 59, 64, 59, 55)
    return [note(pitch, (bar * 6 + index) * eighth) for bar in range(bars)
            for index, pitch in enumerate(pattern)]


def rock_eighths(beat=.5, bars=16):
    """4/4 eighths, bass on beats 1 and 3."""
    notes = []
    for bar in range(bars):
        for index in range(8):
            time = (bar * 8 + index) * beat / 2
            notes.append(note(45 if index in (0, 4) else 57, time))
            notes.append(note(64, time))
    return notes


def test_compound_meter_heard_as_an_eighth_pulse_becomes_six_eight_at_half_tempo():
    meter, bpm, details = detect_meter(nothing_else_matters(), 142.4)
    assert meter == (6, 8)
    assert bpm == 71.2
    assert details["reason"] == "ternary-grouping-eighths"


def test_four_four_songs_stay_in_four_four_with_their_tempo():
    meter, bpm, _ = detect_meter(rock_eighths(), 120)
    assert (meter, bpm) == ((4, 4), 120)


def test_bass_on_every_beat_is_ambiguous_and_keeps_four_four():
    notes = [note(40 if index % 2 == 0 else 59, index * .25) for index in range(128)]
    assert detect_meter(notes, 120)[0] == (4, 4)


def test_waltz_with_a_bass_on_each_bar_is_three_four():
    notes = []
    for bar in range(16):
        for beat in range(3):
            notes.append(note(43 if beat == 0 else 59, (bar * 3 + beat) * .6))
            notes.append(note(62, (bar * 3 + beat) * .6))
    meter, bpm, _ = detect_meter(notes, 100)
    assert (meter, bpm) == ((3, 4), 100)


def test_beats_split_in_three_become_twelve_eight():
    notes = []
    for beat in range(48):
        for index in range(3):
            notes.append(note(40 if beat % 2 == 0 and index == 0 else 59, beat * .75 + index * .25))
    meter, bpm, _ = detect_meter(notes, 80)
    assert (meter, bpm) == ((12, 8), 120)


def test_too_few_notes_keep_the_default():
    assert detect_meter(nothing_else_matters(bars=2), 142.4)[:2] == ((4, 4), 142.4)


def test_six_eight_tab_has_six_eighths_per_bar_and_shows_the_quarter_tempo(tmp_path):
    notes = nothing_else_matters(bars=4)
    meter, bpm, _ = detect_meter(nothing_else_matters(), 142.4)
    destination = tmp_path / "tab.musicxml"
    write_tab(arrange(notes, TUNINGS["guitare"]), destination, TUNINGS["guitare"], bpm, "Test", "guitare",
              meter=meter)
    root = ET.parse(destination).getroot()
    assert root.findtext(".//time/beats") == "6" and root.findtext(".//time/beat-type") == "8"
    assert root.findtext(".//metronome/per-minute") == "71"
    measures = root.findall(".//part/measure")
    first = measures[0]
    pitched = [item for item in first.findall("note") if item.find("chord") is None and item.find("pitch") is not None]
    # Six attacks per bar, the low E opening each of the four bars.
    assert len(pitched) == 6
    for measure in measures[:4]:
        opening = measure.find("note")
        assert opening.findtext("pitch/step") == "E" and opening.findtext("pitch/octave") == "2"


def test_detection_survives_timing_jitter_missing_and_spurious_notes():
    import random

    generator = random.Random(7)
    notes = [{**item, "start": item["start"] + generator.uniform(-.02, .02)}
             for item in nothing_else_matters(bars=40) if generator.random() > .15]
    notes += [note(generator.choice((47, 52, 62, 67)), generator.uniform(0, 100)) for _ in range(30)]
    meter, bpm, _ = detect_meter(notes, 143)
    assert (meter, bpm) == ((6, 8), 71.5)
    rock = [{**item, "start": item["start"] + generator.uniform(-.02, .02)} for item in rock_eighths(bars=40)]
    assert detect_meter(rock, 120)[0] == (4, 4)
