import tempfile
import unittest
import wave
import os
from pathlib import Path
import shutil
import subprocess

import numpy as np

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from preview_intro import inspect_audio, recommend_offset, SAMPLE_RATE


def notes(seconds, amplitude=.05):
    t = np.arange(int(seconds * SAMPLE_RATE)) / SAMPLE_RATE
    return (amplitude * (np.sin(2 * np.pi * 220 * t) + .4 * np.sin(2 * np.pi * 440 * t))).astype(np.float32)


class PreviewIntroTests(unittest.TestCase):
    def test_eleven_seconds_silence(self):
        a = np.r_[np.zeros(11 * SAMPLE_RATE), notes(34)]
        self.assertAlmostEqual(recommend_offset(a), 11, delta=.3)

    def test_broadband_ambience(self):
        a = np.r_[np.random.default_rng(42).normal(0, .02, 11 * SAMPLE_RATE), notes(34)]
        self.assertAlmostEqual(recommend_offset(a), 11, delta=.3)

    def test_quiet_music(self):
        self.assertEqual(recommend_offset(notes(45, .0002)), 0)

    def test_music_with_internal_pause(self):
        self.assertEqual(recommend_offset(np.r_[notes(2), np.zeros(11 * SAMPLE_RATE), notes(32)]), 0)

    def test_insufficient_end(self):
        self.assertEqual(recommend_offset(np.r_[np.zeros(11 * SAMPLE_RATE), notes(20)]), 0)

    def test_only_noise(self):
        self.assertEqual(recommend_offset(np.random.default_rng(0).normal(0, .05, SAMPLE_RATE * 45)), 0)

    def test_silence(self):
        self.assertEqual(recommend_offset(np.zeros(SAMPLE_RATE * 45)), 0)

    def test_tonal_ambience_is_not_removed(self):
        self.assertEqual(recommend_offset(np.r_[notes(11, .001), notes(34)]), 0)

    def test_quiet_polyphonic_intro_before_loud_music(self):
        t = np.arange(10 * SAMPLE_RATE) / SAMPLE_RATE
        chord = .001 * sum(np.sin(2 * np.pi * f * t) for f in (130.81, 164.81, 196, 261.63, 329.63, 392))
        self.assertEqual(recommend_offset(np.r_[chord, notes(35, .3)]), 0)

    @unittest.skipUnless(os.getenv('WEST_COAST_TEST_AUDIO'), 'optional local audio fixture')
    def test_west_coast_official_video_audio(self):
        offset = inspect_audio(os.environ['WEST_COAST_TEST_AUDIO'])
        self.assertGreaterEqual(offset, 9.2)
        self.assertLessEqual(offset, 9.8)

    def test_invalid_audio(self):
        self.assertEqual(recommend_offset(np.array([np.nan])), 0)

    @unittest.skipUnless(shutil.which('ffmpeg'), 'FFmpeg unavailable')
    def test_decoded_audio_and_crop_remain_thirty_seconds(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / 'source.wav'
            output = Path(folder) / 'preview.wav'
            signal = np.r_[np.zeros(11 * SAMPLE_RATE), notes(34)]
            with wave.open(str(source), 'wb') as audio:
                audio.setparams((1, 2, SAMPLE_RATE, 0, 'NONE', 'not compressed'))
                audio.writeframes((signal * 32767).astype('<i2').tobytes())
            offset = inspect_audio(source)
            self.assertAlmostEqual(offset, 11, delta=.3)
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(source), '-ss', str(offset),
                            '-t', '30', str(output)], check=True)
            with wave.open(str(output), 'rb') as audio:
                self.assertEqual(audio.getnframes(), 30 * SAMPLE_RATE)
                preview = np.frombuffer(audio.readframes(audio.getnframes()), dtype='<i2')
            self.assertTrue(np.any(preview[:SAMPLE_RATE]))
            self.assertTrue(np.any(preview[-SAMPLE_RATE:]))


if __name__ == '__main__':
    unittest.main()
