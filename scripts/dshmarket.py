"""Build a private QA fixture for dshmarket catalog-import tests.

Windows dshmarket 1.88.8 and 1.89.1 accept the catalog but reject its
local file installation target. This fixture is not a release asset.
For offline installation, use the original .tgz in DSH Add Plugin.
"""
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import gzip
import json
import re
import tarfile


def digest(data):
    return sha256(data).hexdigest()


def assemble():
    index_path = Path("index.json")
    index = json.loads(index_path.read_text(encoding="utf8"))
    assert index["format"] == 1 and len(index["plugins"]) == 1
    plugin, = index["plugins"]
    version, = plugin["versions"]
    name, number = plugin["name"], version["version"]
    assert name == "dsh-platelens" and re.fullmatch(r"\d+\.\d+\.\d+", number)
    repo = plugin["repository"]["url"]
    assert repo == "https://github.com/gugewang76-ops/dsh-platelens"
    released = datetime.fromtimestamp(version["publishTimestamp"], timezone.utc).date().isoformat()
    source = Path("build")
    filename = f"{name}-{number}.tgz"
    package = (source / filename).read_bytes()
    expected = (source / "SHA256SUMS").read_text(encoding="ascii").splitlines()
    assert f"{digest(package)}  {filename}" in expected
    with tarfile.open(fileobj=BytesIO(package), mode="r:gz") as pkg:
        manifest = json.load(pkg.extractfile("package/package.json"))
        assert (manifest["name"], manifest["version"]) == (name, number)
        assert manifest["dsh"]["bundle"]["patch"] == "./cordis.patch.yml"
        assert not manifest.get("dependencies")
        assert all(k not in manifest["scripts"] for k in ("install", "preinstall", "postinstall", "prepare"))
        assert all(f"package/{key}" in pkg.getnames() for key in ("lib/client.js", "LICENSE", "NOTICES.md", "cordis.patch.yml"))
    rel = f"tarballs/{filename}"
    entry = {
        "name": name, "owner": plugin["author"], "url": repo, "version": number,
        "category": plugin["metadata"]["category"], "description": plugin["description"],
        "added": released, "tarball": "./" + rel,
    }
    catalog = {
        "label": {"zh": "PlateLens · 离线目录", "en": "PlateLens · Offline catalog"},
        "updated": released,
        "categories": {"tools": {"zh": "工具与能力", "en": "Tools"}},
        "plugins": [entry],
    }
    entries = {
        "plugins.json": (json.dumps(catalog, ensure_ascii=False, indent=2) + "\n").encode(),
        rel: package,
    }
    buf = BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.USTAR_FORMAT) as archive:
        for path, content in entries.items():
            member = tarfile.TarInfo(path)
            member.size = len(content)
            member.mode = 0o644
            archive.addfile(member, BytesIO(content))
    data = gzip.compress(buf.getvalue(), compresslevel=9, mtime=0)
    with tarfile.open(fileobj=BytesIO(data), mode="r:gz") as test:
        assert test.getnames() == list(entries)
        for member in test.getmembers():
            assert member.isfile()
            assert test.extractfile(member).read() == entries[member.name]
    folder = source / "qa" / "dshmarket"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"PlateLens-dshmarket-offline-{number}.tgz"
    target.write_bytes(data)
    target.with_suffix(".tgz.sha256").write_text(f"{digest(data)}  {target.name}\n", encoding="ascii")
    print(target.name, len(data), digest(data))
    print("Inner install package", filename, len(package), digest(package))


if __name__ == "__main__":
    assemble()
