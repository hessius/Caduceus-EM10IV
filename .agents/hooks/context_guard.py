#!/usr/bin/env python3
"""AGY PreInvocation hook: debounced context-size watchdog for long sessions.

Checks transcript size / step count once per user turn (invocationNum == 0) and
injects a single reminder per threshold bucket so sessions compact or reset
around 80k-120k tokens instead of drifting into quadratic token burn.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

# Conservative thresholds (transcript.jsonl bytes OR step count):
#   bucket 1 (~80-120k context): >= 450 KB transcript or >= 80 steps
#   bucket 2 (~160k+ context):   >= 1.0 MB transcript or >= 160 steps
BUCKETS = [
    (2, 1_000_000, 160,
     "[Context Watchdog] Session is very large ({kb} KB transcript, {steps} steps). "
     "Finish the current atomic step, write durable state to a file, and recommend `/compact` or a fresh session before continuing."),
    (1, 450_000, 80,
     "[Context Watchdog] Session is growing ({kb} KB transcript, {steps} steps). "
     "Keep tool outputs concise, delegate heavy RE/QA to bounded subagents, and consider `/compact` at the next phase boundary."),
]


def _load_state(path: Path) -> dict:
    try:
        return json.loads(path.read_text())
    except Exception:
        return {}


def _save_state(path: Path, state: dict) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(state))
    except Exception:
        pass


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except Exception:
        print(json.dumps({"injectSteps": []}))
        return 0

    # Gate strictly on turn start so we never spam mid-turn tool loops.
    if payload.get("invocationNum", 0) != 0:
        print(json.dumps({"injectSteps": []}))
        return 0

    steps = int(payload.get("initialNumSteps") or 0)
    tpath = payload.get("transcriptPath") or ""
    tbytes = 0
    if tpath:
        try:
            tbytes = os.path.getsize(tpath)
        except OSError:
            tbytes = 0

    matched = None
    for bucket, min_bytes, min_steps, tmpl in BUCKETS:
        if tbytes >= min_bytes or steps >= min_steps:
            matched = (bucket, tmpl)
            break

    if matched is None:
        print(json.dumps({"injectSteps": []}))
        return 0

    bucket, tmpl = matched
    conv_id = str(payload.get("conversationId") or "default")
    art_dir = payload.get("artifactDirectoryPath") or ""
    state_path = Path(art_dir) / "scratch" / ".context_guard.json" if art_dir else None

    if state_path is not None:
        state = _load_state(state_path)
        if int(state.get(conv_id, 0)) >= bucket:
            print(json.dumps({"injectSteps": []}))
            return 0
        state[conv_id] = bucket
        _save_state(state_path, state)

    msg = tmpl.format(kb=tbytes // 1024, steps=steps)
    print(json.dumps({
        "injectSteps": [
            {"systemMessage": {"systemMessage": msg}}
        ]
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
