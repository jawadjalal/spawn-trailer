"""Verify the response directory and both digests on synthetic build fixtures."""

from hashlib import sha256
from struct import unpack_from
import unittest
import seed


class SeedTests(unittest.TestCase):
    def test_roundtrip(self):
        shared_a, shared_b = b"A" * 1024, b"B" * 1024
        raw = [shared_a + bytes([i]) * 1024 + shared_b for i in (1, 2, 3)]
        out, pack = seed.encode(raw)
        count = unpack_from("<I", out, 68)[0]
        body = out[72 + 8 * count :]
        spans = [unpack_from("<II", out, p) for p in range(72, 72 + 8 * count, 8)]
        self.assertEqual(body, raw[0])
        self.assertEqual(count, 2)
        self.assertEqual(pack, b"".join(body[i : i + n] for i, n in spans))
        self.assertEqual(
            out[:68], b"SED1" + sha256(body).digest() + sha256(pack).digest()
        )

    def test_unrelated_builds(self):
        with self.assertRaises(ValueError):
            seed.encode([bytes([i]) * 1024 for i in (1, 2, 3)])
