"""One seed response containing the original page plus a map of reusable public spans."""

from pathlib import Path
import brotli, hashlib, struct, sys
from shellpack import shared, TRAIN


def encode(inputs):
    parts = []
    pack = shared(inputs, parts)
    if not parts:
        raise ValueError("no reusable spans")
    raw = inputs[0]
    header = (
        b"SED1"
        + hashlib.sha256(raw).digest()
        + hashlib.sha256(pack).digest()
        + struct.pack("<I", len(parts))
    )
    mapping = b"".join(struct.pack("<II", p, q - p) for p, q in parts)
    return header + mapping + raw, pack


if __name__ == "__main__":
    root = Path(sys.argv[1])
    read = lambda n: brotli.decompress((root / (n + ".br")).read_bytes())
    data, pack = encode(
        [(Path(sys.argv[2]) / (s + ".html")).read_bytes() for s in TRAIN]
    )
    if pack != read("shared") or not data.endswith(read("offpulse")):
        raise ValueError("wrong build")
    result = brotli.compress(data, quality=11)
    (root / "offpulse.seed.br").write_bytes(result)
    print("seed size", len(result), "bytes")
