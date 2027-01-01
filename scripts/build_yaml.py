"""Reads build.yaml so the release scripts share one source of truth for the
plugin's identity, version, and artifact list, instead of duplicating field
names between package_release.py and update_manifest.py.
"""
import pathlib
import re

import yaml


def load(path: str = "build.yaml") -> dict:
    return yaml.safe_load(pathlib.Path(path).read_text(encoding="utf-8"))


def jellyfin_version(build: dict) -> str:
    """build.yaml's semantic version with the fourth part Jellyfin expects.

    Jellyfin compares with System.Version, where 1.0.0 is lower than the
    assembly's 1.0.0.0.
    """
    version = str(build["version"])
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise SystemExit(f"error: build.yaml version {version!r} is not MAJOR.MINOR.PATCH")
    return f"{version}.0"
