#!/usr/bin/env python3
"""Unit tests for camtest.py (no emulator, no camera)."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import camtest as c


class Compile(unittest.TestCase):
    def test_commands(self):
        play, steps = c.compile_script("# c\nkey info\ndial main -2\nexpect state 5100\nawait state 5701 3000\nlog hi there\nshot\n")
        self.assertEqual(play.split("\r\n")[1:-2], ["K 1205 0096 0320", "D 1902 -", "D 1902 -", "X 5100", "A 5701 0bb8",
                         "L 0005", "S 0100", "W 0190", "S 0101", "W 0064", "U 0101", "U 0100"])
        self.assertEqual(steps[5]["note"], "hi there")
        self.assertTrue(play.startswith("CADUCEUS PLAY 1\r\n") and play.endswith("END\r\n"))

    def test_refused(self):
        for bad in ("key delete", "key rec", "key info 99", "key info 150 100", "press full", "release half",
                    "expect state 0", "expect sid 1 2", "wait 70000", "", "key info\n" * 49,
                    "press half\nkey ok"):
            with self.subTest(bad=bad[:20]):
                with self.assertRaises(c.ScriptError):
                    c.compile_script(bad)


class Check(unittest.TestCase):
    def setUp(self):
        self.play, self.steps = c.compile_script("key info\nexpect state 5100\n")
        self.used = "#" + self.play[1:]

    def run_check(self, on_card, result):
        return c.check(self.play, self.steps, on_card, result)[0]

    def test_outcomes(self):
        good = "CADUCEUS PLAY RESULT 01 STEP 02\r\n00 5100\r\n01 5100\r\nEND\r\n"
        self.assertEqual(self.run_check(self.used, good), 0)
        self.assertEqual(self.run_check(self.used, "CADUCEUS PLAY RESULT 07 STEP 01\r\n00 5100\r\n01 5701\r\nEND\r\n"), 1)
        self.assertEqual(self.run_check(self.used, good.replace("END\r\n", "")), 1)
        self.assertEqual(self.run_check(self.used, None), 1)
        self.assertEqual(self.run_check(self.play, good), 2)
        self.assertEqual(self.run_check(None, good), 2)
        self.assertEqual(self.run_check("#other", good), 2)

    def test_put_writes_only_the_mod_folder(self):
        with tempfile.TemporaryDirectory() as d:
            c.put(self.play, d)
            self.assertEqual(sorted(str(p.relative_to(d)) for p in Path(d).rglob("*")), ["EM10MOD", "EM10MOD/PLAY.TXT"])


if __name__ == "__main__":
    unittest.main()
