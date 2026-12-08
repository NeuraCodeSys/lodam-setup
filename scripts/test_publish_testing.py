import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

SPEC = importlib.util.spec_from_file_location('publisher', Path(__file__).with_name('publish-testing.py'))
PUBLISHER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PUBLISHER)


class PublisherTest(unittest.TestCase):
    def test_only_approved_https_sources(self):
        self.assertEqual(PUBLISHER.approved_source('https://fixtures.oaiusercontent.com/compiled'), 'https://fixtures.oaiusercontent.com/compiled')
        for value in ('http://fixtures.oaiusercontent.com/compiled', 'https://evil.example/compiled', 'https://oaiusercontent.com.evil.example/compiled', 'https://user:password@fixtures.oaiusercontent.com/compiled', 'https://fixtures.oaiusercontent.com:444/compiled'):
            with self.assertRaises(ValueError):
                PUBLISHER.approved_source(value)

    def scenario(self, corrupt=False, published=False):
        payload = b'synthetic compiled package'
        asset = {'filename': 'package.zip', 'sha256': hashlib.sha256(payload).hexdigest(), 'bytes': len(payload)}
        release = {'testing': True, 'releaseTag': 'testing-' + 'a' * 12, 'sourceCommit': 'a' * 40, 'assets': {}}
        for target in PUBLISHER.SOURCES:
            release['assets'][target] = {**asset, 'filename': 'LoDAMSetup-' + target + '-' + 'a' * 12 + '.zip'}
        archives = []
        for target in PUBLISHER.SOURCES:
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, 'w') as archive:
                filename = release['assets'][target]['filename']
                archive.writestr(filename, b'corrupt' if corrupt else payload)
                archive.writestr(filename + '.sha256', 'not trusted')
            archives.append(buffer.getvalue())
        calls = []
        class Opener:
            def open(self, *args, **kwargs):
                return io.BytesIO(archives.pop(0))
        with tempfile.TemporaryDirectory(prefix='lodam-publisher-test-') as directory:
            path = Path(directory) / 'release.json'
            path.write_text(json.dumps(release))
            original = Path.cwd()
            os.chdir(directory)
            try:
                with patch.dict(os.environ, {variable: 'https://fixtures.oaiusercontent.com/package' for variable in PUBLISHER.SOURCES.values()}), patch.object(PUBLISHER.subprocess, 'check_output', return_value=json.dumps({'isDraft': not published}).encode()), patch.object(PUBLISHER.subprocess, 'run', side_effect=lambda *a, **k: calls.append(a[0])), patch.object(PUBLISHER.urllib.request, 'build_opener', return_value=Opener()), contextlib.redirect_stdout(io.StringIO()):
                    if corrupt or published:
                        with self.assertRaises((ValueError, AssertionError)):
                            PUBLISHER.main()
                    else:
                        PUBLISHER.main()
            finally:
                os.chdir(original)
        return calls

    def test_all_four_packages_verified_before_exposing_release(self):
        calls = self.scenario()
        self.assertEqual(len([c for c in calls if c[1:3] == ['release', 'upload']]), 4)
        self.assertIn('--draft=false', calls[-1])

    def test_corruption_never_uploads_or_publishes(self):
        self.assertEqual(self.scenario(corrupt=True), [])

    def test_existing_public_release_cannot_be_overwritten(self):
        self.assertEqual(self.scenario(published=True), [])


if __name__ == '__main__':
    unittest.main()
