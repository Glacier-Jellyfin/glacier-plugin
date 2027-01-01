#!/usr/bin/env python3
"""Zips exactly the files build.yaml's `artifacts:` list names, from a
`dotnet publish` output directory, into a Jellyfin-plugin-folder-ready release
zip. Deliberately not "zip the whole publish output" - that would also bundle
host-provided assemblies (Jellyfin.Controller.dll etc.) that must not be
copied into a plugin folder on the server.
"""
import argparse
import json
import pathlib
import sys
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import build_yaml  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--publish-dir", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    build = build_yaml.load()
    version = build["version"]
    artifacts = build["artifacts"]

    output_dir = pathlib.Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    zip_path = output_dir / f"Jellyfin.Plugin.Glacier_{version}.zip"

    publish_dir = pathlib.Path(args.publish_dir)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for artifact in artifacts:
            src = publish_dir / artifact
            if not src.exists():
                sys.exit(f"error: {src} not found in publish output ({publish_dir})")
            zf.write(src, artifact)

        # The plugin's picture plus a meta.json that names it. Jellyfin merges
        # a meta.json found in the zip into the one it writes on install
        # (PluginManager.ReconcileManifest, release-12.z), keeping a local
        # imagePath; GET /Plugins/{id}/{version}/Image then serves that file
        # from the plugin folder. autoUpdate is set because the merge takes
        # it from the local file - left out it would read as false.
        image = build.get("image")
        if image:
            image_path = pathlib.Path(image)
            if not image_path.exists():
                sys.exit(f"error: {image_path} (build.yaml image) not found")
            image_url = build.get("imageUrl", "")
            if image_url and image_url.rsplit("/", 1)[-1] != image_path.name:
                sys.exit(
                    f"error: imageUrl must end in {image_path.name}, so Jellyfin finds "
                    "the packed picture instead of downloading the URL"
                )
            zf.write(image_path, image_path.name)
            meta = {
                "guid": build["guid"],
                "name": build["name"],
                "version": build_yaml.jellyfin_version(build),
                "targetAbi": build["targetAbi"],
                "autoUpdate": True,
                "imagePath": image_path.name,
            }
            zf.writestr("meta.json", json.dumps(meta, indent=2) + "\n")

    print(zip_path)


if __name__ == "__main__":
    main()
