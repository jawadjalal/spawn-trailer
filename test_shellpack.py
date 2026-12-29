import unittest
from shellpack import Encoder, shared, decode


class TestShell(unittest.TestCase):
    def test_holdout_and_new_build(self):
        a = b"0123456789ABCDEF" * 90
        pack = shared([a + suffix for suffix in (b"A", b"B", b"C")])
        self.assertEqual(pack, a)
        for raw in [
            a + b"D",
            b"before" + a + b"after",
            b"completely changed",
            b"",
            a + a,
        ]:
            patch = Encoder(pack).encode(raw)
            self.assertEqual(decode(pack, patch), raw)
            with self.assertRaises(ValueError):
                decode(b"wrong", patch)

    def test_no_common_data(self):
        pack = shared([b"A" * 512, b"B" * 512, b"C" * 512])
        self.assertEqual(pack, b"")
        self.assertEqual(decode(pack, Encoder(pack).encode(b"A" * 5000)), b"A" * 5000)
