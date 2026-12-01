"""Choose the time signature of a guitar tab from its notes and the detected pulse.

Beat trackers find the most regular pulse, which in a compound meter is often the eighth
note (Nothing Else Matters: 6/8 heard as a 143 BPM pulse). Written in 4/4 at that tempo,
the bars hold 4 eighths instead of 6 and fall at the wrong places. Here the lowest note
of each attack (the bass) tells how pulses group: every 3 or 6 pulses → ternary, every
2, 4 or 8 → binary. Only the notation changes: the speed heard stays the same.

The returned bpm always counts quarter notes, as MusicXML and MIDI expect, and as
Songsterr and Guitar Pro display it (Nothing Else Matters: ♩ = 71 in 6/8).
"""

MERGE = .045
BASS_CEILING = 55  # G3: the bass line of a guitar part sits below
MIN_ATTACKS = 24
MIN_BASS = 8


def attack_groups(notes):
    groups = []
    for note in sorted(notes, key=lambda item: item["start"]):
        if groups and note["start"] - groups[-1][0] <= MERGE:
            groups[-1][1].append(note)
        else:
            groups.append((note["start"], [note]))
    return groups


def periodicity(times, period, lag, tolerance=.12):
    """Share of the times followed by another time lag periods later."""
    if not times:
        return 0.
    window = tolerance * period
    target = lag * period
    hits = 0
    j = 0
    for i, time in enumerate(times):
        j = max(j, i + 1)
        while j < len(times) and times[j] - time < target - window:
            j += 1
        if j < len(times) and abs(times[j] - time - target) <= window:
            hits += 1
    return hits / len(times)


def subdivision(starts, period):
    """Shares of inter-attack gaps that split the pulse in three and in two."""
    ternary = binary = 0
    counted = 0
    for left, right in zip(starts, starts[1:]):
        ratio = (right - left) / period
        if ratio > 1.1 or ratio < .15:
            continue
        counted += 1
        if min(abs(ratio - 1 / 3), abs(ratio - 2 / 3)) <= .07:
            ternary += 1
        elif min(abs(ratio - .5), abs(ratio - .25), abs(ratio - .75)) <= .06:
            binary += 1
    if not counted:
        return 0., 0.
    return ternary / counted, binary / counted


def detect_meter(notes, bpm):
    """Return ((beats, beat_type), quarter-note bpm, details) for the tab.

    Falls back to (4, 4) and the given bpm whenever the evidence is thin or ambiguous:
    a wrong 6/8 is worse than the usual 4/4."""
    details = {"pulse_bpm": bpm}
    groups = attack_groups(notes)
    if not bpm or len(groups) < MIN_ATTACKS:
        return (4, 4), bpm, {**details, "reason": "few-attacks"}
    period = 60 / bpm
    starts = [start for start, _ in groups]

    ternary_sub, binary_sub = subdivision(starts, period)
    details.update(ternary_subdivision=round(ternary_sub, 2), binary_subdivision=round(binary_sub, 2))
    if bpm < 110 and ternary_sub >= .4 and ternary_sub >= 2 * binary_sub:
        # The pulse is a dotted quarter split in three eighths (slow blues, shuffle written
        # straight): 12/8 keeps the bars of the 4/4 reading.
        return (12, 8), round(bpm * 1.5, 2), {**details, "reason": "ternary-subdivision"}

    bass = [start for start, group in groups if min(note["pitch"] for note in group) <= BASS_CEILING]
    if len(bass) < MIN_BASS:
        return (4, 4), bpm, {**details, "reason": "no-bass-line"}
    score = {lag: periodicity(bass, period, lag) for lag in (2, 3, 4, 6, 8)}
    details["bass_periodicity"] = {str(lag): round(value, 2) for lag, value in score.items()}
    ternary = max(score[3], score[6])
    binary = max(score[2], score[4], score[8])
    if ternary < .35 or ternary < 1.3 * binary:
        return (4, 4), bpm, {**details, "reason": "binary-grouping"}
    bass_every_six = score[3] < .7 * score[6]
    if bpm >= 140 or (bpm >= 90 and bass_every_six):
        # The pulse is the eighth note: two dotted quarters per bar.
        return (6, 8), round(bpm / 2, 2), {**details, "reason": "ternary-grouping-eighths"}
    return (3, 4), bpm, {**details, "reason": "ternary-grouping-quarters"}
