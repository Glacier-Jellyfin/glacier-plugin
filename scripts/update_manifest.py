#!/usr/bin/env python3
"""Adds/updates this plugin's version entry in the self-hosted Jellyfin plugin
repository manifest (manifest.json).

Schema matches what Jellyfin's installer actually parses -
MediaBrowser.Model.Updates.PackageInfo / VersionInfo, verified directly
against the jellyfin/jellyfin server source (see PROJECT.md) rather than
assumed: a JSON array of packages, each with `guid`/`name`/`versions[]`, and
each version carrying `version`/`changelog`/`targetAbi`/`sourceUrl`/
`checksum`/`timestamp`. `checksum` must be the uppercase hex MD5 of the
release zip - that's what Emby.Server.Implementations.Updates.
InstallationManager compares against after downloading it.

Most fields come from build.yaml, which stays the single source of truth for
the plugin's identity and version; only the release-time values build.yaml
can't know in advance (where the zip ended up, its checksum) are passed in.
"""
import argparse
import datetime
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import build_yaml  # noqa: E402


def version_key(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest-path", default="manifest.json")
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--checksum", required=True)
    args = parser.parse_args()

    build = build_yaml.load()
    path = pathlib.Path(args.manifest_path)
    manifest = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []

    guid = build["guid"]
    package = next((pkg for pkg in manifest if pkg.get("guid", "").lower() == guid.lower()), None)
    if package is None:
        package = {"guid": guid, "versions": []}
        manifest.append(package)

    package["name"] = build["name"]
    package["description"] = build["description"]
    package["overview"] = build["overview"]
    package["owner"] = build["owner"]
    package["category"] = build["category"]
    package["imageUrl"] = build.get("imageUrl", "")

    version = build_yaml.jellyfin_version(build)
    versions = package["versions"]
    versions[:] = [v for v in versions if v.get("version") != version]
    versions.append(
        {
            "version": version,
            "changelog": build.get("changelog", ""),
            "targetAbi": build["targetAbi"],
            "sourceUrl": args.source_url,
            "checksum": args.checksum,
            "timestamp": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
    )
    # Newest first (the user's call, 2026-09-30) - matches other plugins'
    # manifests and is what an admin looking for the latest version wants,
    # rather than the plain ascending order System.Version comparison alone
    # would suggest. Jellyfin's installer picks by comparing versions, not
    # by list position, so this is display order only.
    versions.sort(key=lambda v: version_key(v["version"]), reverse=True)

    path.write_text(json.dumps(manifest, indent=4) + "\n", encoding="utf-8")
    print(f"{path} updated with version {version}")


if __name__ == "__main__":
    main()
