"""Reads build.yaml so the release scripts share one source of truth for the
plugin's identity, version, and artifact list, instead of duplicating field
names between package_release.py and update_manifest.py.
"""
import pathlib

import yaml


def load(path: str = "build.yaml") -> dict:
    return yaml.safe_load(pathlib.Path(path).read_text(encoding="utf-8"))
