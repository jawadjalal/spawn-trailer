"""Offline proof on signed-out public fixtures only. Never train on user requests.
Derive a fixed pack from three build fixtures and encode new pages using exact byte matches.
"""

import brotli, hashlib, json, struct, sys
from pathlib import Path
from functools import lru_cache
from time import perf_counter

TRAIN = ("offpulse", "aftershock", "windowlight")
TEST = (
    "leccy-life-london",
    "breakaway-flight-lab",
    "earth-modded",
    "bike-life-killhaven",
    "criss-cross",
    "earth-rendering-performance",
    "hightrick-show-off",
    "jetpack-life-global-server",
    "optimized",
    "recoil-angels",
    "shrink-me",
    "the-long-road",
)
sha = lambda b: hashlib.sha256(b).digest()


def shared(train, spans=None):
    # Keep only long spans present verbatim in every public calibration fixture.
    seed, *others = train
    pieces, i = [], 0
    while i + 512 <= len(seed):
        if not all(seed[i : i + 512] in p for p in others):
            i += 128
            continue
        a, b = i + 512, len(seed) + 1
        while b - a > 1:
            mid = (a + b) // 2
            if all(seed[i:mid] in p for p in others):
                a = mid
            else:
                b = mid
        pieces.append(seed[i:a])
        if spans is not None:
            spans.append((i, a))
        i = a
    return b"".join(pieces)


class Encoder:
    def __init__(self, pack):
        self.pack = pack
        self.index = {}
        for i in range(0, len(pack) - 31, 32):
            keys = self.index.setdefault(pack[i : i + 32], [])
            if len(keys) < 8:
                keys.append(i)

    def encode(self, raw):
        # Binary envelope: format, public pack id, content digest, output length,
        # then literal length, literal bytes, copy offset and length per instruction.
        out = bytearray(
            b"SPK1" + sha(self.pack) + sha(raw) + struct.pack("<I", len(raw))
        )
        i = written = 0
        while i + 32 <= len(raw):
            best = (0, 0)
            for p in self.index.get(raw[i : i + 32], ()):
                end = min(len(raw) - i, len(self.pack) - p)
                a, b = 32, min(64, end + 1)
                while b <= end and self.pack[p : p + b] == raw[i : i + b]:
                    a, b = b, min(b * 2, end + 1)
                while b > a + 1:
                    m = (a + b) // 2
                    if self.pack[p : p + m] == raw[i : i + m]:
                        a = m
                    else:
                        b = m
                best = max(best, (a, p))
            n, p = best
            if n < 64:
                i += 1
                continue
            while p and i > written and self.pack[p - 1] == raw[i - 1]:
                p -= 1
                i -= 1
                n += 1
            out.extend(
                struct.pack("<I", i - written)
                + raw[written:i]
                + struct.pack("<II", p, n)
            )
            i += n
            written = i
        out.extend(
            struct.pack("<I", len(raw) - written)
            + raw[written:]
            + struct.pack("<II", 0, 0)
        )
        return bytes(out)


def decode(pack, delta):
    if delta[:4] != b"SPK1" or delta[4:36] != sha(pack):
        raise ValueError("pack mismatch")
    (size,) = struct.unpack_from("<I", delta, 68)
    if size > 8 * 1024 * 1024:
        raise ValueError("too large")
    i, out = 72, bytearray()
    while i < len(delta):
        (n,) = struct.unpack_from("<I", delta, i)
        i += 4
        out.extend(delta[i : i + n])
        i += n
        p, n = struct.unpack_from("<II", delta, i)
        i += 8
        if p + n > len(pack) or len(out) + n > size:
            raise ValueError("bounds")
        out.extend(pack[p : p + n])
    if len(out) != size or sha(out) != delta[36:68]:
        raise ValueError("corrupt")
    return bytes(out)


def build(root, dest):
    raw = lambda name: (root / (name + ".html")).read_bytes()
    dest.mkdir(exist_ok=True, parents=True)
    pack = shared([raw(s) for s in TRAIN])
    enc = Encoder(pack)

    def store(name, b):
        blob = brotli.compress(b, quality=11)
        if brotli.decompress(blob) != b:
            raise ValueError("Brotli")
        (dest / (name + ".br")).write_bytes(blob)
        return len(blob)

    info = {
        "calibration": TRAIN,
        "pack": store("shared", pack),
        "packRaw": len(pack),
        "id": sha(pack).hex(),
        "pages": {},
    }
    for name in (TRAIN[0], *TEST):
        src = raw(name)
        t = perf_counter()
        patch = enc.encode(src)
        elapsed = round((perf_counter() - t) * 1000, 1)
        if decode(pack, patch) != src:
            raise ValueError(name)
        before = store(name, src)
        after = store(name + ".patch", patch)
        info["pages"][name] = dict(
            before=before,
            after=after,
            raw=len(src),
            digest=sha(src).hex(),
            verified=True,
            buildMs=elapsed,
        )
        print(name, before, after, elapsed, flush=True)
    (dest / "pack.json").write_text(json.dumps(info, indent=2) + "\n")


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
