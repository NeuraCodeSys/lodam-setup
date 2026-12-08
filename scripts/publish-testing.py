"""Manual promotion of locally verified compiled artifacts. No source build, tests or scans."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import urllib.parse
import urllib.request
import zipfile

REPO = 'NeuraCodeSys/lodam-setup'
SOURCES = {'linux-x64': 'LODAM_LINUX_URL', 'windows-x64': 'LODAM_WINDOWS_URL',
           'macos-x64': 'LODAM_MACOS_INTEL_URL', 'macos-arm64': 'LODAM_MACOS_ARM_URL'}


def approved_source(value):
    url = urllib.parse.urlsplit(value)
    if (url.scheme != 'https' or url.username or url.password or url.port not in (None, 443)
            or not url.hostname or not url.hostname.endswith('.oaiusercontent.com')):
        raise ValueError('Unapproved temporary artifact source')
    return value


class BoundedRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        approved_source(new_url)
        return super().redirect_request(request, response, code, message, headers, new_url)


def main():
    release = json.loads(Path('release.json').read_text())
    assert release['testing'] is True and release['releaseTag'] == 'testing-' + release['sourceCommit'][:12]
    tag = release['releaseTag']
    existing = json.loads(subprocess.check_output(['gh', 'release', 'view', tag, '--repo', REPO, '--json', 'isDraft']))
    if not existing['isDraft']:
        raise ValueError('Refusing to overwrite an already published release')
    opener = urllib.request.build_opener(BoundedRedirect())
    for target, variable in SOURCES.items():
        source = approved_source(os.environ[variable])
        print('::add-mask::' + source, flush=True)
        asset = release['assets'][target]
        filename = asset['filename']
        assert filename == 'LoDAMSetup-' + target + '-' + release['sourceCommit'][:12] + '.zip'
        with tempfile.TemporaryDirectory(prefix='lodam-promote-') as directory:
            root = Path(directory)
            outer = root / 'artifact.zip'
            with opener.open(source, timeout=120) as response, outer.open('wb') as output:
                count = 0
                while chunk := response.read(1024 * 1024):
                    count += len(chunk)
                    if count > 512 * 1024 * 1024:
                        raise ValueError('Artifact archive exceeds the bounded size')
                    output.write(chunk)
            package = root / filename
            with zipfile.ZipFile(outer) as archive:
                assert sorted(archive.namelist()) == sorted([filename, filename + '.sha256'])
                assert archive.getinfo(filename).file_size == asset['bytes']
                with archive.open(filename) as stream, package.open('wb') as output:
                    sha = hashlib.sha256()
                    count = 0
                    while chunk := stream.read(1024 * 1024):
                        count += len(chunk)
                        if count > asset['bytes']:
                            raise ValueError('Native package exceeds the pinned size')
                        sha.update(chunk)
                        output.write(chunk)
                assert count == asset['bytes'] and sha.hexdigest() == asset['sha256']
            checksum = root / (filename + '.sha256')
            checksum.write_text(asset['sha256'] + '  ' + filename + '\n')
            subprocess.run(['gh', 'release', 'upload', tag, str(package), str(checksum), '--repo', REPO, '--clobber'], check=True)
            print('Published verified package: ' + target, flush=True)
    subprocess.run(['gh', 'release', 'edit', tag, '--repo', REPO, '--draft=false', '--prerelease', '--latest=false'], check=True)
    print('Published unsigned testing release. No test suites or scans ran here.', flush=True)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        raise SystemExit('Publication failed; the release remains draft. Check source expiry, permissions and pinned checksums.')
