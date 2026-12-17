#!/usr/bin/env python3
"""Smoke and unit tests for e140_atlas.json, build_e140_atlas.py, and fw.py."""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
ATLAS_PATH = ROOT / "port/config/e140_atlas.json"
FW_PY = SCRIPT_DIR / "fw.py"
GUARD_PY = SCRIPT_DIR / "check_repo_guard.py"


def run_fw(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(FW_PY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=check,
    )


class TestE140Atlas(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.raw_bytes = ATLAS_PATH.read_bytes()
        cls.data = json.loads(cls.raw_bytes.decode("utf-8"))
        cls.symbols = cls.data["symbols"]
        cls.by_addr = {int(s["addr"], 16): s for s in cls.symbols}

    def test_schema_and_size(self) -> None:
        for key in ("schema", "model", "firmware", "cpu_base", "main_sha256", "policy", "stats", "symbols"):
            self.assertIn(key, self.data)
        self.assertEqual(self.data["model"], "E140")
        self.assertEqual(self.data["cpu_base"], "0x60020020")
        self.assertLess(len(self.raw_bytes), 400_000, "e140_atlas.json must stay well under 400 KB")

    def test_sorted_unique_addresses(self) -> None:
        addrs = [int(s["addr"], 16) for s in self.symbols]
        self.assertEqual(addrs, sorted(addrs), "symbols must be address-sorted")
        self.assertEqual(len(addrs), len(set(addrs)), "duplicate addresses found")

    def test_verified_vs_lead_separation(self) -> None:
        valid_ver_status = {"camera-tested", "emulator-only", "analysis/guess"}
        verified_cnt = 0
        lead_cnt = 0
        for s in self.symbols:
            self.assertIn("verified", s)
            if s["verified"] is True:
                verified_cnt += 1
                self.assertIn(s["status"], valid_ver_status, f"bad verified status: {s}")
                self.assertNotEqual(s["status"], "ep7-lead")
            else:
                lead_cnt += 1
                self.assertIs(s["verified"], False)
                self.assertEqual(s["status"], "ep7-lead")
                for req in ("ep7_addr", "method", "score", "confidence"):
                    self.assertIn(req, s, f"missing lead field {req}: {s}")
                self.assertIn(s["confidence"], ("medium", "high"))
        self.assertGreaterEqual(verified_cnt, 150)
        self.assertGreaterEqual(lead_cnt, 300)
        self.assertEqual(self.data["stats"]["verified"], verified_cnt)
        self.assertEqual(self.data["stats"]["ep7_leads"], lead_cnt)

    def test_verified_wins_and_accuracy(self) -> None:
        # E-P7 calls 0x6005e971 "prop_get", E140 verified name at 0x6005e96f is "prop_getter"
        pg = self.by_addr[0x6005E96F]
        self.assertTrue(pg["verified"])
        self.assertEqual(pg["name"], "prop_getter")
        self.assertEqual(pg["kind"], "func")
        self.assertEqual(pg.get("ep7_addr"), "0x6005e971")

        # Negated camera-tested strings in FACTS.md must NOT be mislabeled camera-tested
        self.assertNotEqual(self.by_addr[0x602AC1C2]["status"], "camera-tested")
        self.assertNotEqual(self.by_addr[0x6031C64E]["status"], "camera-tested")

        # Function kinds not misclassified as data/table
        self.assertEqual(self.by_addr[0x600317AC]["kind"], "func")
        self.assertEqual(self.by_addr[0x603BE3C2]["kind"], "func")
        self.assertEqual(self.by_addr[0x603544DA]["kind"], "func")

        # Cross-check accuracy
        xc = self.data["stats"]["ep7_crosscheck"]
        self.assertGreaterEqual(xc["sigfind_matched_med_high"], 25)
        self.assertEqual(xc["disagree"], 0)
        self.assertEqual(xc["exact_agree"], xc["sigfind_matched_med_high"])


class TestFwCli(unittest.TestCase):
    def test_info(self) -> None:
        r = run_fw("info")
        self.assertIn("base=0x60020020", r.stdout)
        self.assertIn("26,214,336", r.stdout)
        self.assertIn("5f2bfb367a7d65278fae1338bb10181ca8de8ebbd9a83f9e89bec4db9ade1fa5", r.stdout)

    def test_dis_annotated_and_raw(self) -> None:
        r = run_fw("dis", "0x6005e96f", "+0x20")
        self.assertIn("prop_getter:", r.stdout)
        self.assertIn("[ep7-lead]", r.stdout)

        r_raw = run_fw("dis", "0x6005e96f", "+0x20", "--no-atlas")
        self.assertNotIn("prop_getter:", r_raw.stdout)
        self.assertNotIn("[ep7-lead]", r_raw.stdout)
        self.assertIn("6005e96f:", r_raw.stdout)

    def test_func_prop_getter_and_load_section(self) -> None:
        r1 = run_fw("func", "0x6005e96f")
        self.assertIn("prop_getter:", r1.stdout)
        self.assertIn("ret\t[d2,d3],12", r1.stdout)
        self.assertIn("--- func 0x6005e96f..0x6005e991", r1.stdout)
        self.assertIn("Callees:", r1.stdout)
        self.assertIn("Data/Atlas refs:", r1.stdout)
        self.assertIn("Strings:", r1.stdout)

        r2 = run_fw("func", "0x600457f5")
        self.assertIn("load_section:", r2.stdout)
        self.assertIn("section_end", r2.stdout)
        self.assertIn("desc_table", r2.stdout)
        self.assertIn("COPIED", r2.stdout)
        self.assertIn('"UserSub_FlashReadErr:"', r2.stdout)

    def test_read_find_xref(self) -> None:
        rr = run_fw("read", "0x60046754", "32", "--as", "ascii")
        self.assertEqual(rr.stdout.strip(), "UserSub_FlashReadErr:")

        rf = run_fw("find", "--ascii", "UserSub_FlashReadErr:")
        self.assertIn("60046754", rf.stdout)

        rx = run_fw("xref", "0x60045794", "--max", "20")
        self.assertIn("600457fa", rx.stdout)

    def test_sym_query_and_add_roundtrip(self) -> None:
        r_txt = run_fw("sym", "prop_getter")
        self.assertIn("0x6005e96f", r_txt.stdout)
        self.assertIn("prop_getter", r_txt.stdout)

        r_addr = run_fw("sym", "0x6005e980")
        self.assertIn("0x6005e96f (+0x11)", r_addr.stdout)
        self.assertIn("verified=true", r_addr.stdout)

        r_sub = run_fw("sym", "--subsystem", "boot", "--verified-only")
        self.assertIn("load_section", r_sub.stdout)
        self.assertNotIn("[ep7-lead", r_sub.stdout)

        with tempfile.TemporaryDirectory() as td:
            tmp_atlas = Path(td) / "e140_atlas.json"
            shutil.copy2(ATLAS_PATH, tmp_atlas)

            # 1. Add a brand new verified symbol
            r_add = run_fw(
                "sym", "--atlas", str(tmp_atlas),
                "--add", "0x60020100", "test_new_fn",
                "--kind", "func", "--status", "emulator-only",
                "--subsystem", "boot", "--sig", "d0 -> d0",
                "--notes", "unit test roundtrip",
            )
            self.assertIn("test_new_fn", r_add.stdout)

            r_chk = run_fw("sym", "--atlas", str(tmp_atlas), "0x60020100")
            self.assertIn("test_new_fn", r_chk.stdout)
            self.assertIn("verified=true", r_chk.stdout)
            self.assertIn("status=emulator-only", r_chk.stdout)

            # 2. Promote an existing ep7-lead to verified
            d = json.loads(tmp_atlas.read_text())
            lead = next(s for s in d["symbols"] if not s["verified"])
            r_prom = run_fw(
                "sym", "--atlas", str(tmp_atlas),
                "--add", lead["addr"], lead["name"],
                "--kind", "func", "--status", "analysis/guess",
            )
            self.assertIn(lead["name"], r_prom.stdout)
            d2 = json.loads(tmp_atlas.read_text())
            by_a = {s["addr"]: s for s in d2["symbols"]}
            promoted = by_a[lead["addr"]]
            self.assertTrue(promoted["verified"])
            self.assertEqual(promoted["status"], "analysis/guess")
            self.assertEqual(promoted.get("ep7_addr"), lead["ep7_addr"])
            addrs = [int(s["addr"], 16) for s in d2["symbols"]]
            self.assertEqual(addrs, sorted(addrs))

    def test_sid(self) -> None:
        r = run_fw("sid", "111", "270")
        self.assertIn("sid 111: prop=0x9481 idx=0", r.stdout)
        self.assertIn("sid 270: prop=0x3081 idx=0", r.stdout)
        self.assertIn("[1, 3, 2, 4, 9]", r.stdout)

    def test_space(self) -> None:
        r = run_fw("space")
        self.assertIn("7,796 B", r.stdout)
        self.assertIn("0x6121c000..0x6122c000", r.stdout)
        self.assertIn("FREE", r.stdout)

    def test_batch(self) -> None:
        r = run_fw(
            "batch",
            "sym prop_getter",
            "sid 111 270",
            "dis 0x6005e96f +0x20",
        )
        self.assertIn("=== sym prop_getter ===", r.stdout)
        self.assertIn("=== sid 111 270 ===", r.stdout)
        self.assertIn("=== dis 0x6005e96f +0x20 ===", r.stdout)
        self.assertIn("prop=0x9481", r.stdout)
        self.assertIn("prop=0x3081", r.stdout)
        self.assertIn("prop_getter:", r.stdout)

    def test_ep7_dis(self) -> None:
        r = run_fw("--ep7", "dis", "0x6005e971", "+0x20")
        self.assertIn("prop_get:", r.stdout)
        self.assertIn("prop_lookup", r.stdout)

    def test_repo_guard(self) -> None:
        r = subprocess.run(
            [sys.executable, str(GUARD_PY), "--root", str(ROOT)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertIn("PASS", r.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
