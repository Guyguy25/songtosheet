"""Run the actual staged worker pre-transcription block without loading the GPU models."""
import ast
import math
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from preview_intro import inspect_audio, MAX_SHIFT

SOURCE = Path(__file__).resolve().parents[1] / 'track_worker.py'


def definitions():
    tree = ast.parse(SOURCE.read_text(encoding='utf-8'))
    defs = [node for node in tree.body if isinstance(node, ast.FunctionDef)
            and node.name in {'smart_intro_enabled', 'prepare_preview', 'fetch_audio'}]
    namespace = {'math': math, 'os': os, 'inspect_audio': inspect_audio, 'MAX_SHIFT': MAX_SHIFT,
                 'AUDIO_FORMATS': {'.mp3': 'mp3', '.m4a': 'mov', '.wav': 'wav'},
                 'run': lambda args, **kw: subprocess.check_output(args, **kw).decode().strip()}
    exec(compile(ast.Module(body=defs, type_ignores=[]), str(SOURCE), 'exec'), namespace)
    process = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'process_job')
    temp = next(node for node in ast.walk(process) if isinstance(node, ast.With)
                and any(isinstance(c.context_expr, ast.Call) and isinstance(c.context_expr.func, ast.Attribute)
                        and c.context_expr.func.attr == 'TemporaryDirectory' for c in node.items))
    start = next(i for i,node in enumerate(temp.body) if isinstance(node, ast.Assign)
                 and any(isinstance(t, ast.Name) and t.id == 'preview_metadata' for t in node.targets))
    code = compile(ast.Module(body=temp.body[start:start+4], type_ignores=[]), str(SOURCE), 'exec')
    return namespace, code


def job(start=0, end=30000, smart=True):
    return {'id': 'test', 'youtube_id': 'example', 'smart_intro': smart, 'preview_limit': 30,
            'excerpt': {'start_ms': start, 'end_ms': end}}


class IntegrationTests(unittest.TestCase):
    def test_feature_flag_and_manual_selection(self):
        ns, _ = definitions()
        with patch.dict(os.environ, {'TRACK_SMART_INTRO':'1'}):
            self.assertTrue(ns['smart_intro_enabled'](job()))
            self.assertFalse(ns['smart_intro_enabled'](job(smart=False)))
            self.assertFalse(ns['smart_intro_enabled'](job(10000, 40000)))
        with patch.dict(os.environ, {'TRACK_SMART_INTRO':'0'}):
            self.assertFalse(ns['smart_intro_enabled'](job()))

    def test_youtube_range_and_fallback(self):
        ns, _ = definitions(); ranges=[]
        def fake_download(vid, folder, start, end):
            ranges.append((start,end))
            return None if len(ranges)==1 else (Path('section.m4a'),100)
        ns['download_youtube_section']=fake_download
        with patch.dict(os.environ, {'TRACK_SMART_INTRO':'1','TRACK_YOUTUBE_SECTIONS':'1'}):
            ns['fetch_audio'](None,job(),Path('.'))
        self.assertEqual(ranges,[(0,45.5),(0,30.5)])

    @unittest.skipUnless(os.getenv('WEST_COAST_TEST_AUDIO'), 'optional local audio fixture')
    def test_worker_actual_crop_and_metadata(self):
        ns, code=definitions()
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {'TRACK_SMART_INTRO':'1'}):
            ns.update(job=job(), directory=Path(folder), audio=Path(os.environ['WEST_COAST_TEST_AUDIO']), section=None)
            exec(code, ns)
            self.assertEqual(ns['preview_metadata']['effective_excerpt'], {'start_ms':9592,'end_ms':39592})
            self.assertEqual(ns['source_duration'],30)
            duration = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration',
                        '-of','default=noprint_wrappers=1:nokey=1',str(ns['audio'])]))
            self.assertAlmostEqual(duration,30,places=2)


if __name__ == '__main__':
    unittest.main()
