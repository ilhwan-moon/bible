import importlib.util, pathlib, unittest, urllib.error
from unittest import mock

spec = importlib.util.spec_from_file_location('yt', pathlib.Path(__file__).with_name('youtube.py'))
yt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(yt)

GOOD = b'''<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><entry><yt:videoId>abc</yt:videoId><title>Sermon - P. Kim</title><published>2026-12-13T18:00:00+00:00</published></entry></feed>'''

class Resp:
    def __init__(s, b): s.b = b
    def read(s): return s.b
    def __enter__(s): return s
    def __exit__(s, *a): return False

class T(unittest.TestCase):
    @mock.patch.object(yt.time, 'sleep')
    def test_retry_then_ok(self, _):
        seq = [urllib.error.URLError('x'), Resp(b'<feed xmlns="http://www.w3.org/2005/Atom"/>'), Resp(GOOD)]
        def f(*a, **k):
            v = seq.pop(0)
            if isinstance(v, Exception): raise v
            return v
        with mock.patch.object(yt.urllib.request, 'urlopen', f):
            self.assertEqual(len(yt.fetch_feed('c').findall('a:entry', yt.NS)), 1)

    @mock.patch.object(yt.time, 'sleep')
    def test_gives_up_after_limit(self, _):
        calls = []
        def f(*a, **k): calls.append(1); raise urllib.error.URLError('down')
        with mock.patch.object(yt.urllib.request, 'urlopen', f):
            with self.assertRaises(Exception): yt.fetch_feed('c')
        self.assertEqual(len(calls), 5)

    def test_main_exit_code_on_failure(self):
        with mock.patch.object(yt, 'one', side_effect=RuntimeError('boom')):
            self.assertEqual(yt.main(), 1)
        with mock.patch.object(yt, 'one'):
            self.assertEqual(yt.main(), 0)

if __name__ == '__main__': unittest.main()
