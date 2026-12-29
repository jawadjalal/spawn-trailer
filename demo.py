"""Generate inert test pages with known overlap. No source pages or clips needed."""

import argparse
from base64 import b64encode
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
import shutil
import sys

import brotli

import seed
from shellpack import TRAIN, TEST, build


def generate(root):
    rng = Random(2026)

    def payload(size):
        return b64encode(rng.randbytes(size))

    # Intentionally high overlap in most pages. The last page shares almost
    # nothing so the demo also exercises a patch that can cost more than HTML.
    common = payload(90_000)
    for i, name in enumerate((*TRAIN, *TEST)):
        prefix = b"<!doctype html><title>" + name.encode() + b"</title><pre>"
        core = common if name != TEST[-1] else payload(90_000)
        tail = payload(4_000 + i * 1_000)
        (root / (name + ".html")).write_bytes(
            prefix + core + b"</pre><pre>" + tail + b"</pre>"
        )

    dest = root / "pack"
    build(root, dest)
    packet, pack = seed.encode([(root / (s + ".html")).read_bytes() for s in TRAIN])
    assert pack == brotli.decompress((dest / "shared.br").read_bytes())
    (dest / "offpulse.seed.br").write_bytes(brotli.compress(packet))
    (dest / "synthetic").touch()
    return dest


def make_clips(dest):
    # A familiar moving FFmpeg test pattern, encoded once per format.
    base = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=640x360:rate=30:duration=3",
        "-an",
        "-threads",
        "2",
    ]
    for suffix, options in [
        (".jpg", ["-frames:v", "1", "-q:v", "3"]),
        (
            ".avif",
            [
                "-frames:v",
                "1",
                "-c:v",
                "libaom-av1",
                "-cpu-used",
                "8",
                "-still-picture",
                "1",
            ],
        ),
        (".mp4", ["-c:v", "libx264", "-crf", "26", "-movflags", "+faststart"]),
        (
            "-45.mp4",
            [
                "-c:v",
                "libaom-av1",
                "-cpu-used",
                "8",
                "-crf",
                "45",
                "-movflags",
                "+faststart",
            ],
        ),
    ]:
        target = dest / ("m05" + suffix)
        run([*base, *options, str(target)], check=True)
        for slug in ("m08", "m14"):
            shutil.copyfile(target, dest / (slug + suffix))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--serve",
        action="store_true",
        help="also generate test video and open a loopback server",
    )
    parser.add_argument(
        "--build",
        action="store_true",
        help="save fixtures under out/pack for the automated browser tests",
    )
    args = parser.parse_args()
    if args.build:
        root = Path("out")
        root.mkdir(exist_ok=True)
        if (root / "pack").exists():
            parser.error("out/pack exists. Move it before rebuilding.")
        with TemporaryDirectory() as stage:
            pack = generate(Path(stage))
            make_clips(pack)
            shutil.copytree(pack, root / "pack")
        print("Synthetic fixtures are ready in out/pack.")
        return
    with TemporaryDirectory() as folder:
        root = Path(folder)
        print(
            "Synthetic pages only. Columns: name, full bytes, patch bytes, encode ms.",
            flush=True,
        )
        pack = generate(root)
        run(["node", "audit-fast.mjs", str(pack), str(root / "audit.json")], check=True)
        if args.serve:
            print("Making a synthetic preview locally…", flush=True)
            make_clips(pack)
            run([sys.executable, "replay.py", str(pack), "125000", "--url"], check=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
