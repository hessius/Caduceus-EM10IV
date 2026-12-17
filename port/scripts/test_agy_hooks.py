#!/usr/bin/env python3
"""Unit tests for AGY lifecycle hooks (.agents/hooks.json, guard.py, context_guard.py)."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AGENTS_DIR = ROOT / ".agents"
GUARD = AGENTS_DIR / "hooks" / "guard.py"
CTX_GUARD = AGENTS_DIR / "hooks" / "context_guard.py"


def run_hook(script: Path, payload: dict) -> dict:
    proc = subprocess.run(
        [sys.executable, str(script)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        check=True,
        cwd=AGENTS_DIR,
    )
    return json.loads(proc.stdout)


class TestAgyHooks(unittest.TestCase):
    def test_hooks_json_valid(self):
        cfg = json.loads((AGENTS_DIR / "hooks.json").read_text())
        self.assertIn("caduceus-write-guard", cfg)
        self.assertIn("caduceus-context-watchdog", cfg)
        self.assertIn("PreToolUse", cfg["caduceus-write-guard"])
        self.assertIn("PreInvocation", cfg["caduceus-context-watchdog"])

    def test_guard_blocks_refs_and_stock(self):
        res1 = run_hook(GUARD, {
            "cwd": str(ROOT),
            "toolCall": {"name": "edit_file", "args": {"Path": str(ROOT / "refs/caduceus-ep7/README.md")}},
        })
        self.assertEqual(res1["decision"], "deny")
        self.assertIn("refs", res1["reason"])

        res2 = run_hook(GUARD, {
            "cwd": str(ROOT),
            "toolCall": {
                "name": "mcp_agy-fast_fast_apply_edits",
                "args": {"edits": [{"path": "firmware/stock/OLY_E_140_1100_0000_0000.BIN", "create": "x"}]},
            },
        })
        self.assertEqual(res2["decision"], "deny")
        self.assertIn("firmware/stock", res2["reason"])

    def test_guard_allows_normal_paths(self):
        res = run_hook(GUARD, {
            "cwd": str(ROOT),
            "toolCall": {"name": "edit_file", "args": {"Path": str(ROOT / "port/docs/FACTS.md")}},
        })
        self.assertEqual(res["decision"], "allow")

    def test_context_guard_threshold_and_debounce(self):
        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)
            tfile = td_path / "transcript.jsonl"
            tfile.write_bytes(b"x" * 1000)

            # Small session -> no injection
            r0 = run_hook(CTX_GUARD, {
                "conversationId": "c1",
                "invocationNum": 0,
                "initialNumSteps": 10,
                "transcriptPath": str(tfile),
                "artifactDirectoryPath": str(td_path / "art"),
            })
            self.assertEqual(r0, {"injectSteps": []})

            # Mid-turn (invocationNum > 0) -> never injects even if huge
            r_mid = run_hook(CTX_GUARD, {
                "conversationId": "c1",
                "invocationNum": 2,
                "initialNumSteps": 200,
                "transcriptPath": str(tfile),
                "artifactDirectoryPath": str(td_path / "art"),
            })
            self.assertEqual(r_mid, {"injectSteps": []})

            # Bucket 1 triggers once, then debounces
            r1 = run_hook(CTX_GUARD, {
                "conversationId": "c1",
                "invocationNum": 0,
                "initialNumSteps": 90,
                "transcriptPath": str(tfile),
                "artifactDirectoryPath": str(td_path / "art"),
            })
            self.assertEqual(len(r1["injectSteps"]), 1)
            self.assertIn("systemMessage", r1["injectSteps"][0])

            r1_dup = run_hook(CTX_GUARD, {
                "conversationId": "c1",
                "invocationNum": 0,
                "initialNumSteps": 95,
                "transcriptPath": str(tfile),
                "artifactDirectoryPath": str(td_path / "art"),
            })
            self.assertEqual(r1_dup, {"injectSteps": []})

            # Bucket 2 triggers once when crossing 160 steps
            r2 = run_hook(CTX_GUARD, {
                "conversationId": "c1",
                "invocationNum": 0,
                "initialNumSteps": 165,
                "transcriptPath": str(tfile),
                "artifactDirectoryPath": str(td_path / "art"),
            })
            self.assertEqual(len(r2["injectSteps"]), 1)
            self.assertIn("/compact", r2["injectSteps"][0]["systemMessage"]["systemMessage"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
