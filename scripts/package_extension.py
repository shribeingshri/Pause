"""Package the PAUSE Chrome Manifest V3 runtime files into a clean ZIP archive.

Excludes node_modules, tests, package*.json, and developer docs.
"""

from __future__ import annotations

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT / "extension"
OUT_ZIP = ROOT / "static" / "downloads" / "pause-chrome-extension.zip"

RUNTIME_FILES = [
    "manifest.json",
    "background.js",
    "shared.js",
    "extractors.js",
    "render.js",
    "ui.js",
    "gmail.js",
    "whatsapp.js",
    "popup.html",
    "popup.js",
    "options.html",
    "options.js",
    "styles.css",
    "icons/icon16.png",
    "icons/icon48.png",
    "icons/icon128.png",
]


def build_extension_zip(out_path: Path = OUT_ZIP) -> Path:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel in RUNTIME_FILES:
            src = EXT_DIR / rel
            if not src.exists():
                raise FileNotFoundError(f"Missing runtime extension file: {src}")
            zf.write(src, arcname=f"pause-extension/{rel}")
    return out_path


if __name__ == "__main__":
    zip_path = build_extension_zip()
    with zipfile.ZipFile(zip_path, "r") as zf:
        names = zf.namelist()
    size_kb = round(zip_path.stat().st_size / 1024, 1)
    print(f"Built {zip_path} ({size_kb} KB, {len(names)} files):")
    for n in names:
        print(f"  - {n}")
