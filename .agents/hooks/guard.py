#!/usr/bin/env python3
"""AGY PreToolUse hook: block writes/edits to read-only refs/ and firmware/stock/."""
from __future__ import annotations

import json
import os
import sys

BLOCKED_SEGMENTS = ("/refs/", "/firmware/stock/")


def _is_blocked(path: str, cwd: str) -> str | None:
    if not path:
        return None
    norm = os.path.normpath(os.path.join(cwd, path)) if not os.path.isabs(path) else os.path.normpath(path)
    norm_slash = "/" + norm.replace("\\", "/").strip("/") + "/"
    for seg in BLOCKED_SEGMENTS:
        if seg in norm_slash:
            return f"Blocked by AGENTS.md Rules 1/3: '{path}' is inside read-only {seg.strip('/')}/."
    return None


def _extract_paths(args: dict) -> list[str]:
    paths: list[str] = []
    for key in ("Path", "path", "TargetFile", "targetFile"):
        val = args.get(key)
        if isinstance(val, str):
            paths.append(val)
    edits = args.get("edits")
    if isinstance(edits, str):
        try:
            edits = json.loads(edits)
        except Exception:
            edits = None
    if isinstance(edits, list):
        for item in edits:
            if isinstance(item, dict) and isinstance(item.get("path"), str):
                paths.append(item["path"])
    return paths


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except Exception:
        print(json.dumps({"decision": "allow"}))
        return 0

    args = (payload.get("toolCall") or {}).get("args") or {}
    cwd = (args.get("cwd") if isinstance(args, dict) and isinstance(args.get("cwd"), str) else None) or payload.get("cwd") or ""
    if isinstance(args, dict):
        for p in _extract_paths(args):
            reason = _is_blocked(p, cwd)
            if reason:
                print(json.dumps({"decision": "deny", "reason": reason}))
                return 0

    print(json.dumps({"decision": "allow"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
