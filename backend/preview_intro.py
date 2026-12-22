"""Conservative, independent preflight for a default 30-second preview.

No source separation or transcription. Never remove internal pauses. If evidence
is ambiguous, the original start is kept. This is not a speech classifier.
"""

import math
import subprocess

import numpy as np

SAMPLE_RATE = 16000
MAX_SHIFT = 15.0
MIN_SHIFT = 1.0


def recommend_offset(samples, sample_rate=SAMPLE_RATE, length=30.0):
    """Return a conservative offset relative to the beginning of the audio.

    The input must contain the requested preview plus enough trailing context.
    Returns zero if there is not enough audio for an equally long preview.
    """
    samples = np.asarray(samples, dtype=np.float32)
    if samples.ndim != 1 or sample_rate != SAMPLE_RATE or length <= 0:
        return 0.0
    available = min(MAX_SHIFT, len(samples) / sample_rate - length)
    if available < MIN_SHIFT or not np.isfinite(samples).all():
        return 0.0
    frame, hop = 2048, 1024
    region = samples[:int((MAX_SHIFT + 1) * sample_rate)]
    if len(region) < frame:
        return 0.0
    windows = np.lib.stride_tricks.sliding_window_view(region, frame)[::hop]
    rms = np.sqrt(np.mean(windows ** 2, axis=1))
    power = np.abs(np.fft.rfft(windows * np.hanning(frame), axis=1)) ** 2
    band = power[:, 7:769]  # roughly 55 Hz to 6 kHz
    total = np.sum(band, axis=1) + 1e-20
    smooth = band[:, :-2] + band[:, 1:-1] + band[:, 2:]
    concentration = np.max(smooth, axis=1) / total
    flatness = np.exp(np.mean(np.log(band + 1e-20), axis=1)) / (np.mean(band, axis=1) + 1e-20)
    # Protect quiet but structured notes and any potentially musical sound.
    audible = rms > 0.00006
    tonal = audible & ((concentration > 0.11) | (flatness < 0.07))
    # First handle silence and clearly broadband ambience.
    noise = audible & (concentration < 0.045) & (flatness > 0.20)
    safe = (~audible) | noise
    for i in range(len(tonal) - 5):
        if not safe[i] and not tonal[i]:
            break
        if tonal[i]:
            if np.count_nonzero(tonal[i:i + 6]) < 3:
                break
            offset = max(0.0, i * hop / sample_rate - 0.12)
            if MIN_SHIFT <= offset <= available:
                return math.floor(offset * 1000) / 1000
            if offset < MIN_SHIFT:
                # Early musical evidence may instead be coloured ambience; use
                # the stricter contrast test below, which protects tonal sounds.
                break
            return 0.0

    # Coloured ambience (e.g. surf) can have considerable energy in a narrow
    # frequency range without a stable pitch. Require a clear, sustained change
    # in both spectral structure and loudness, never loudness by itself.
    centred = (windows - windows.mean(axis=1, keepdims=True)) * np.hanning(frame)
    autocorr = np.fft.irfft(np.abs(np.fft.rfft(centred, n=2 * frame, axis=1)) ** 2, axis=1)
    autocorr /= autocorr[:, :1] + 1e-20
    lags = autocorr[:, 18:300]
    peaks = (lags[:, 1:-1] > lags[:, :-2]) & (lags[:, 1:-1] >= lags[:, 2:])
    periodicity = np.max(np.where(peaks, lags[:, 1:-1], 0), axis=1)
    strong = audible & ((concentration > 0.26) | (flatness < 0.075) | (periodicity > 0.65))
    broadband = (concentration < 0.22) & (flatness > 0.10)
    for i in np.flatnonzero(strong):
        # The very first credible pitch is an upper bound on the cut. Never
        # search later if a preceding tone or uncertain prominent sound exists.
        if i * hop / sample_rate < MIN_SHIFT or i + 12 > len(strong):
            return 0.0
        prefix = audible[:i]
        if not np.any(prefix):
            return 0.0
        if np.mean(broadband[:i][prefix]) < 0.95:
            return 0.0
        after = slice(i, i + 12)
        if (np.count_nonzero(strong[after]) < 7 or
                np.median(rms[after]) < 1.8 * np.median(rms[:i][prefix]) or
                np.median(concentration[after]) < 0.26 or
                np.median(flatness[after]) > 0.09):
            return 0.0
        offset = max(0.0, i * hop / sample_rate - 0.20)
        if MIN_SHIFT <= offset <= available:
            return math.floor(offset * 1000) / 1000
        return 0.0
    return 0.0


def inspect_audio(path, *, start=0.0, length=30.0):
    """Decode only a short window; failure must never block generation."""
    try:
        result = subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-ss", str(start),
             "-i", str(path), "-map", "0:a:0", "-t", str(length + MAX_SHIFT),
             "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "f32le", "pipe:1"],
            capture_output=True, check=True, timeout=8,
        )
        return recommend_offset(np.frombuffer(result.stdout, dtype="<f4"), length=length)
    except (OSError, ValueError, subprocess.SubprocessError):
        return 0.0
