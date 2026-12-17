#!/usr/bin/env python3
"""Reproducible, offline, zero-LLM-token builder for port/config/e140_atlas.json.

Sources:
  1. Verified E140 symbols parsed from:
     - port/config/e140.json (services, ram_slots, ui, hooks, proven_section_tails)
     - port/docs/address_map.md (Master table §1 + verified §2 tables/hooks)
     - port/docs/FACTS.md (Core APIs, Hook sites, ART submenu, Job types, LV SCP,
       Custom Menu, Vertical video, Movie Log, XPan)
  2. Unverified masked-signature leads transferred offline from E-P7 1.1 via
     refs/caduceus-ep7/tools/atlas/sigfind.py map (medium + high confidence only).

Safety policy (AGENTS.md Rules 6, 7, 9):
  - Verified E140 symbols always have verified=true and status in
    {camera-tested, emulator-only, analysis/guess}.
  - Transferred E-P7 leads always have verified=false and status="ep7-lead"
    plus ep7_addr/method/score/confidence.
  - On any address collision, verified E140 entries ALWAYS win (never overwritten
    by a lead).

Usage:
  python3 port/scripts/build_e140_atlas.py --seed
  python3 port/scripts/build_e140_atlas.py --add ADDR NAME --kind func --status analysis/guess [...]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ATLAS = ROOT / "port/config/e140_atlas.json"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_em10iv as b  # noqa: E402

VALID_KINDS = ("func", "data", "table", "hook", "site")
VALID_VERIFIED_STATUSES = ("analysis/guess", "emulator-only", "camera-tested")
STATUS_RANK = {
    "ep7-lead": 0,
    "analysis/guess": 1,
    "emulator-only": 2,
    "camera-tested": 3,
}
KIND_RANK = {
    "site": 1,
    "data": 2,
    "table": 3,
    "hook": 4,
    "func": 5,
}


def find_main_root(root: Path = ROOT) -> Path:
    """Resolve the main git worktree root so read-only inputs work from .worktrees/*."""
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "--git-common-dir"],
            cwd=root,
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
        if out:
            p = Path(out)
            if not p.is_absolute():
                p = (root / p).resolve()
            if p.name == ".git":
                return p.parent
    except (OSError, subprocess.CalledProcessError):
        pass
    dotgit = root / ".git"
    if dotgit.is_file():
        m = re.match(r"^gitdir:\s*(.+)$", dotgit.read_text().strip())
        if m:
            gd = Path(m.group(1))
            if not gd.is_absolute():
                gd = (root / gd).resolve()
            for anc in [gd, *gd.parents]:
                if anc.name == ".git":
                    return anc.parent
    return root


def resolve_input(rel: str, root: Path = ROOT) -> Path:
    """Resolve a read-only input relative to root first, then the main git worktree root."""
    p = root / rel
    if p.exists():
        return p
    main_root = find_main_root(root)
    if main_root != root:
        mp = main_root / rel
        if mp.exists():
            return mp
    return p


def load_e140_main(root: Path = ROOT) -> tuple[bytes, int, Path]:
    """Load verified decoded E140 v1.1 0x100 main image, caching locally under root/tmp/fwcache."""
    cfg = json.loads((root / "port/config/e140.json").read_text())
    base_raw = cfg["stock"]["main_base"]
    base = int(base_raw, 16) if isinstance(base_raw, str) else int(base_raw)
    want_sha = cfg["stock"]["main_sha256"]

    local_cache = root / "tmp/fwcache/e140_0100.dec.bin"
    candidates = [local_cache]
    main_root = find_main_root(root)
    if main_root != root:
        candidates.append(main_root / "tmp/fwcache/e140_0100.dec.bin")

    for cp in candidates:
        if cp.exists():
            data = cp.read_bytes()
            if len(data) == cfg["stock"]["main_size"] and hashlib.sha256(data).hexdigest() == want_sha:
                return data, base, cp

    stock_path = resolve_input(f"firmware/stock/{cfg['stock']['filename']}", root)
    if not stock_path.exists():
        raise FileNotFoundError(f"Missing stock firmware: {stock_path}")
    stock_bytes = stock_path.read_bytes()
    if len(stock_bytes) != cfg["stock"]["size"]:
        raise RuntimeError(f"Stock size mismatch: {len(stock_bytes)} != {cfg['stock']['size']}")
    sha = hashlib.sha256(stock_bytes).hexdigest()
    if sha != cfg["stock"]["sha256"]:
        raise RuntimeError(f"Stock SHA-256 mismatch: {sha} != {cfg['stock']['sha256']}")

    comps = b.oe_parse(stock_bytes)
    by_kind = {c["kind"]: c for c in comps}
    data = by_kind[0x100]["dec"]
    if len(data) != cfg["stock"]["main_size"]:
        raise RuntimeError(f"Decoded 0x100 size mismatch: {len(data)}")
    msha = hashlib.sha256(data).hexdigest()
    if msha != want_sha:
        raise RuntimeError(f"Decoded 0x100 SHA-256 mismatch: {msha} != {want_sha}")

    local_cache.parent.mkdir(parents=True, exist_ok=True)
    local_cache.write_bytes(data)
    return data, base, local_cache


def fmt_addr(addr: int) -> str:
    return f"0x{addr:08x}"


def infer_subsystem(name: str, addr: int = 0) -> str:
    n = name.lower()
    if any(k in n for k in ("load_section", "section_end", "desc_table", "copied", "boot_diag")):
        return "boot"
    if re.match(r"^sec\d+_", n) or "tail_start" in n or "sec6_ext" in n:
        return "layout"
    if any(k in n for k in ("rec_limit", "movie_", "video_", "avm_", "tkhd", "orientation_")):
        return "movie"
    if any(k in n for k in (
        "dev_stage", "gamma", "color_selector", "color_builder", "color_table",
        "tone_", "chroma_", "wb_gain", "ccm_", "effect_key", "grain", "halation",
        "sf_", "ir_swap", "job_", "base_curve", "hl_wl", "hl_w", "cc_sel", "cc_hl", "fs_hook",
    )) or n.startswith("isp_") or "_isp_" in n:
        return "pipeline"
    if any(k in n for k in (
        "fw_viewer", "fw_text", "fw_body", "label_", "osd_", "art_", "scp_",
        "color_creator", "c3d_", "vgcreate", "popup_", "group8", "d1_", "min_ss",
        "lcd_", "lv_mono", "custom_menu", "sidebar", "submenu",
    )):
        return "ui"
    if any(k in n for k in ("cap_", "picmode", "sharp", "rs_", "xpan", "aspect", "af_", "ag1", "ag2", "capthr")):
        return "capture"
    if any(k in n for k in ("prop_", "validator_", "setting_", "sid_prop")):
        return "settings"
    if any(k in n for k in ("fopen", "fclose", "fwrite", "fread", "ftell", "fseek", "mount_", "media_status", "res_")):
        return "fileio"
    if any(k in n for k in ("appevent", "event_manager", "hls_tid", "api_event")):
        return "events"
    if any(k in n for k in ("malloc", "free", "pool_", "heap_", "get_tid", "bus_", "cache_flush", "wdt", "p_base", "p_handle", "p_block")):
        return "rtos"
    if 0x60C00000 <= addr < 0x6121C000:
        return "ui"
    if 0x60300000 <= addr < 0x60400000:
        return "pipeline"
    return "core"


def infer_kind(name: str, default: str = "func") -> str:
    n = name.lower()
    if n in ("dev_stage_list", "isp_desc_write", "tone_ctrl_spline", "get_tid", "fw_viewer_draw", "fw_viewer_builder"):
        return "func"
    if n in ("appevent_any", "appevent_s1_hook_site"):
        return "hook"
    if n.endswith("_hook") or n.startswith("hook_") or "_hook_" in n:
        return "hook"
    if n.endswith(("_table", "_tbl", "_knots", "_jt", "_switch", "_rows", "_vals", "_desc", "_rect", "_ids", "_rec", "_mat", "_action")):
        return "table"
    if n.endswith(("_latch", "_bitmask", "_status", "_handle", "_base", "_ctrl", "_view", "_ptr", "_mute", "_state")) or n in ("hls_tid", "copied", "media_status", "olyhfweventmanager") or n.startswith("str_"):
        return "data"
    return default


def normalize_status(text: str, default: str = "analysis/guess") -> str:
    # Strip negated camera-tested phrases (AGENTS.md Rule 9: never mislabel unverified as camera-tested)
    t = re.sub(r"\bnot\s+(?:yet\s+)?camera[- ]tested\b", "", text.lower())
    t = re.sub(r"\bnot\s+(?:yet\s+)?emulator[- ]only\b", "", t)
    if "camera-tested" in t or "camera tested" in t:
        return "camera-tested"
    if "emulator-only" in t or "emulator only" in t:
        return "emulator-only"
    if "analysis/guess" in t:
        return "analysis/guess"
    return default


def expand_hex_tokens(cell: str) -> list[int]:
    """Extract 32-bit hex addresses from a cell, expanding slash-suffix shorthands like 0x60634d6b/d74/df0."""
    # Ignore address ranges like 0x61fa7678..0x61fa76c0
    cleaned = re.sub(r"0x[0-9a-fA-F]+\.\.(?:0x)?[0-9a-fA-F]+", " ", cell)
    cleaned = cleaned.replace("`", "")
    addrs: list[int] = []
    # Match full 0xXXXXXXXX followed by optional /suffixes (which may be full 0x... or short hex suffixes)
    for m in re.finditer(r"(0x[0-9a-fA-F]{6,8})((?:\s*/\s*(?:0x)?[0-9a-fA-F]{2,8})*)", cleaned):
        base_hex = m.group(1)[2:]
        if len(base_hex) != 8:
            continue
        addrs.append(int(base_hex, 16))
        tail = m.group(2)
        if tail:
            for part in re.findall(r"/\s*(?:0x)?([0-9a-fA-F]{2,8})", tail):
                if len(part) == 8:
                    addrs.append(int(part, 16))
                elif len(part) < 8:
                    full = base_hex[: 8 - len(part)] + part
                    addrs.append(int(full, 16))
    return addrs


def slugify_name(raw: str) -> str:
    """Convert a doc label to a clean identifier."""
    s = raw.strip().strip("`").strip()
    # Prefer backticked identifier if it's the primary name
    bt = re.findall(r"`([^`]+)`", raw)
    if bt and not bt[0].startswith("0x"):
        s = bt[0]
    s = re.sub(r"\([^)]*\)", "", s).strip()
    s = re.sub(r"[^A-Za-z0-9_]+", "_", s).strip("_")
    return s


def merge_verified(table: dict[int, dict[str, Any]], entry: dict[str, Any]) -> None:
    """Insert or merge a verified E140 symbol, preserving strongest status and richest metadata."""
    addr = int(entry["addr"], 16)
    entry = dict(entry)
    entry["addr"] = fmt_addr(addr)
    entry["verified"] = True
    if entry.get("status") not in VALID_VERIFIED_STATUSES:
        entry["status"] = "analysis/guess"
    if entry.get("kind") not in VALID_KINDS:
        entry["kind"] = infer_kind(entry["name"])
    if not entry.get("subsystem"):
        entry["subsystem"] = infer_subsystem(entry["name"], addr)

    cur = table.get(addr)
    if cur is None:
        table[addr] = entry
        return

    # Upgrade status to strongest proven level
    if STATUS_RANK[entry["status"]] > STATUS_RANK[cur["status"]]:
        cur["status"] = entry["status"]

    # Prefer curated/canonical names from e140.json or address_map over generic doc labels
    cur_prio = cur.get("_prio", 0)
    new_prio = entry.get("_prio", 0)
    if new_prio > cur_prio:
        cur["name"] = entry["name"]
        cur["kind"] = entry["kind"]
        cur["subsystem"] = entry["subsystem"]
        cur["_prio"] = new_prio
    elif new_prio == cur_prio and KIND_RANK.get(entry["kind"], 0) > KIND_RANK.get(cur["kind"], 0):
        cur["kind"] = entry["kind"]

    if entry.get("ep7_addr") and not cur.get("ep7_addr"):
        cur["ep7_addr"] = entry["ep7_addr"]
    if entry.get("sig") and not cur.get("sig"):
        cur["sig"] = entry["sig"]
    if entry.get("manual"):
        cur["manual"] = True
    if entry.get("notes"):
        if not cur.get("notes"):
            cur["notes"] = entry["notes"]
        elif cur["notes"] in entry["notes"]:
            cur["notes"] = entry["notes"][:240]
        elif entry["notes"] not in cur["notes"] and len(cur["notes"]) < 140:
            cur["notes"] = f"{cur['notes']}; {entry['notes']}"[:240]
    if entry.get("source") and entry["source"] not in cur.get("source", ""):
        cur["source"] = f"{cur['source']}, {entry['source']}" if cur.get("source") else entry["source"]


def parse_e140_json(root: Path, table: dict[int, dict[str, Any]]) -> None:
    cfg = json.loads((root / "port/config/e140.json").read_text())
    src = "port/config/e140.json"

    for name, val in cfg.get("services", {}).items():
        if not isinstance(val, str) or not val.startswith("0x"):
            continue
        addr = int(val, 16)
        merge_verified(table, {
            "addr": fmt_addr(addr),
            "name": name,
            "kind": infer_kind(name, "func"),
            "subsystem": infer_subsystem(name, addr),
            "status": "analysis/guess",
            "source": f"{src}:services",
            "_prio": 30,
        })

    ram_names = {
        "copied_bitmask": ("COPIED", "boot", "emulator-only", "Section-copied bitmask (bit n-1 = section n)"),
        "media_status_sd": ("MEDIA_STATUS", "fileio", "analysis/guess", "SD media status word (0xf000 = mounted)"),
        "event_manager": ("OlyHfwEventManager", "events", "emulator-only", "Event manager RAM singleton"),
        "hls_tid": ("HLS_TID", "events", "emulator-only", "HLS_EVENT task id (EventMgr +172)"),
        "p_handle_u16": ("p_handle_u16", "rtos", "emulator-only", "EventMgr +174 padding storing Pool-1 P-block handle"),
        "p_base": ("p_block_base", "rtos", "emulator-only", "Uncached base for Pool-1 P-block (0xa1b00000 + (h<<7))"),
    }
    for key, (sym_name, sub, st, note) in ram_names.items():
        val = cfg.get("ram_slots", {}).get(key)
        if isinstance(val, str) and val.startswith("0x"):
            merge_verified(table, {
                "addr": val,
                "name": sym_name,
                "kind": "data",
                "subsystem": sub,
                "status": st,
                "notes": note,
                "source": f"{src}:ram_slots",
                "_prio": 30,
            })

    ui_map = {
        "sid_prop_table": ("sid_prop_table", "table", "settings", "emulator-only", "sid -> (key | idx<<16) u32 table (base + 4*sid)"),
        "color_creator_ctrl": ("color_creator_ctrl", "data", "ui", "analysis/guess", "Color Creator 56B controller (0x13a9)"),
        "color_creator_view": ("color_creator_view", "data", "ui", "analysis/guess", "Color Creator view descriptor (0x13a9)"),
    }
    for key, (sym_name, kind, sub, st, note) in ui_map.items():
        val = cfg.get("ui", {}).get(key)
        if isinstance(val, str) and val.startswith("0x"):
            merge_verified(table, {
                "addr": val,
                "name": sym_name,
                "kind": kind,
                "subsystem": sub,
                "status": st,
                "notes": note,
                "source": f"{src}:ui",
                "_prio": 30,
            })

    # Named hooks
    for hkey, hval in cfg.get("hooks", {}).items():
        if not isinstance(hval, dict):
            continue
        note = hval.get("note") or hval.get("notes") or ""
        status = normalize_status(hval.get("status", "") + " " + note, "analysis/guess")
        if "site" in hval and isinstance(hval["site"], str) and hval["site"].startswith("0x"):
            hname = hkey if hkey.endswith("_hook") else f"{hkey}_hook"
            extra = []
            if hval.get("resume"):
                extra.append(f"resume {hval['resume']}")
            if hval.get("callee"):
                extra.append(f"callee {hval['callee']}")
            full_note = note[:180] if note else ", ".join(extra)
            merge_verified(table, {
                "addr": hval["site"],
                "name": hname,
                "kind": "hook",
                "subsystem": infer_subsystem(hkey, int(hval["site"], 16)),
                "status": status,
                "notes": full_note,
                "source": f"{src}:hooks.{hkey}",
                "_prio": 22,
            })
        # Extract key named sub-addresses inside hook descriptors
        special = [
            ("getter", "orientation_getter", "func", "movie", "EXIF orientation getter (d0=EXIF code; retf)"),
            ("latch", "video_rot_latch", "data", "movie", "Vertical video orientation latch byte in sensor .bss padding"),
            ("avm_log", "avm_log", "func", "movie", "AVM logger"),
            ("str_rec_free", "str_rec_free", "data", "movie", "REC_FREE log string"),
            ("rect_table", "c3d_atlas3_rect_table", "table", "ui", "C3D Atlas #3 sprite rect table"),
        ]
        for field, sname, skind, ssub, snote in special:
            v = hval.get(field)
            if isinstance(v, str) and v.startswith("0x"):
                merge_verified(table, {
                    "addr": v,
                    "name": sname,
                    "kind": skind,
                    "subsystem": ssub,
                    "status": status,
                    "notes": snote,
                    "source": f"{src}:hooks.{hkey}",
                    "_prio": 25,
                })
        if hkey == "art_atlas_hook" and isinstance(hval.get("callee"), str):
            merge_verified(table, {
                "addr": hval["callee"],
                "name": "vgCreateImageDataDMP",
                "kind": "func",
                "subsystem": "ui",
                "status": "camera-tested",
                "notes": "OpenVG DMP image upload (sole callee of art_atlas_hook)",
                "source": f"{src}:hooks.art_atlas_hook",
                "_prio": 28,
            })
        if hkey == "rs_probe_hook" and isinstance(hval.get("callee"), str):
            merge_verified(table, {
                "addr": hval["callee"],
                "name": "rs_readout_decider",
                "kind": "func",
                "subsystem": "capture",
                "status": "emulator-only",
                "notes": "Per-capture electronic/rolling readout decider",
                "source": f"{src}:hooks.rs_probe_hook",
                "_prio": 28,
            })

    for sec in cfg.get("proven_section_tails", {}).get("sections", []):
        n = sec["section"]
        ts = sec["tail_start"]
        le = sec["loaded_end"]
        sz = sec["bytes"]
        role = sec.get("role", "")
        merge_verified(table, {
            "addr": ts,
            "name": f"sec{n}_tail_start",
            "kind": "site",
            "subsystem": "layout",
            "status": "emulator-only",
            "notes": f"Sec {n} proven free tail {ts}..{le} ({sz} B); {role}",
            "source": f"{src}:proven_section_tails",
            "_prio": 20,
        })


def parse_address_map_md(root: Path, table: dict[int, dict[str, Any]]) -> None:
    path = root / "port/docs/address_map.md"
    lines = path.read_text().splitlines()

    # §1 Master Address Mapping Table
    in_master = False
    for line in lines:
        if line.startswith("## 1."):
            in_master = True
            continue
        if in_master and line.startswith("## "):
            break
        if not in_master or not line.startswith("|"):
            continue
        cols = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cols) < 8 or cols[0] == "Component" or set(cols[0]) <= {"-", ":"}:
            continue
        comp, ep7_col, e140_col, _method, _ver, _risk, status_col, notes_col = cols[:8]
        if "NOT used" in comp:
            continue
        e140_addrs = expand_hex_tokens(e140_col)
        if not e140_addrs:
            continue
        ep7_addrs = expand_hex_tokens(ep7_col)
        status = normalize_status(status_col, "analysis/guess")
        notes = re.sub(r"`([^`]*)`", r"\1", notes_col).strip()

        # Derive clean per-address names when a row packs multiple slash-separated entries
        raw_parts = [p.strip() for p in re.split(r"\s*/\s*", comp)]
        names: list[str] = []
        if len(e140_addrs) == 1:
            # Special cleanup for rows like "EventMgr +174 padding slot (`p_handle_u16`)"
            bt = re.findall(r"`([^`]+)`", comp)
            if "p_handle_u16" in comp:
                names = ["p_handle_u16"]
            elif "Color Creator" in comp and "controller" in comp:
                names = ["color_creator_ctrl"]
            elif "Color Creator" in comp and "view" in comp:
                names = ["color_creator_view"]
            elif "Body" in comp and "label descriptor" in comp:
                names = ["fw_body_label_desc"]
            elif bt and not bt[0].startswith("0x"):
                names = [slugify_name(bt[0])]
            else:
                names = [slugify_name(comp)]
        elif len(e140_addrs) == 3 and "Heap Pool" in comp:
            names = ["pool_base_table", "pool_count_table", "pool_blk_size_table"]
        elif len(e140_addrs) == 2 and "picmode_capture" in comp:
            names = ["picmode_capture", "picmode_capture_custom"]
        elif len(e140_addrs) == 2 and "validator_lookup" in comp:
            names = ["validator_lookup", "validator_wrapper"]
        elif len(e140_addrs) == 2 and "color_builder_general" in comp:
            names = ["color_builder_general", "color_builder_art"]
        elif len(e140_addrs) == 2 and "tone_ctrl_spline" in comp:
            names = ["tone_ctrl_spline", "tone_ctrl_knots"]
        elif len(raw_parts) == len(e140_addrs):
            names = [slugify_name(p) for p in raw_parts]
        else:
            base_nm = slugify_name(comp)
            names = [base_nm if i == 0 else f"{base_nm}_{i}" for i in range(len(e140_addrs))]

        for i, addr in enumerate(e140_addrs):
            nm = names[i] if i < len(names) else f"sym_{addr:08x}"
            ep7_a = fmt_addr(ep7_addrs[i]) if i < len(ep7_addrs) else (
                fmt_addr(ep7_addrs[0]) if len(ep7_addrs) == 1 and i == 0 else None
            )
            entry: dict[str, Any] = {
                "addr": fmt_addr(addr),
                "name": nm,
                "kind": infer_kind(nm, "func"),
                "subsystem": infer_subsystem(nm, addr),
                "status": status,
                "notes": notes[:220],
                "source": "port/docs/address_map.md §1",
                "_prio": 28,
            }
            if ep7_a:
                entry["ep7_addr"] = ep7_a
            merge_verified(table, entry)

    # §2 verified tables / hooks mentioned explicitly in address_map.md
    text = path.read_text()
    doc_verified_extra = [
        (0x60C50CB5, "c3d_load_atlas", "func", "ui", "camera-tested", "C3D atlas loader (calls vgCreateImageDataDMP @ 0x60c50d86)"),
        (0x60F06C94, "c3d_atlas1_rect_table", "table", "ui", "emulator-only", "C3D Atlas #1 (512x256) sprite rect table"),
        (0x60F06D94, "c3d_atlas2_rect_table", "table", "ui", "emulator-only", "C3D Atlas #2 (512x512) sprite rect table"),
        (0x60F06FF4, "c3d_atlas3_rect_table", "table", "ui", "camera-tested", "C3D Atlas #3 (1024x512) sprite rect table"),
        (0x60FBB644, "art_sidebar_tbl1", "table", "ui", "emulator-only", "ART left-hand sidebar stock table 1"),
        (0x60FBCF14, "art_sidebar_tbl2", "table", "ui", "emulator-only", "ART left-hand sidebar stock table 2"),
        (0x60DE2941, "art_sidebar_row_count", "func", "ui", "camera-tested", "ART sidebar row count function (hook @ 0x60de29ae)"),
        (0x60D5E849, "art_sidebar_row_sid", "func", "ui", "emulator-only", "ART sidebar row SID selector (hooks @ 0x60d5e89b/923/996)"),
        (0x60D59EA5, "art_sidebar_viewer_init", "func", "ui", "emulator-only", "Art_Select_Menu_Viewer init"),
        (0x60D05939, "osd_icon_inner_blit", "func", "ui", "camera-tested", "OSD icon inner blit helper"),
        (0x61FC0E58, "osd_icon_table_ptr", "data", "ui", "camera-tested", "OSD icon table pointer in RAM"),
        (0x6114D7CC, "art_picker_str_ids", "table", "ui", "emulator-only", "31-entry ART Picker/SCP/Live Control kind=4 str_id table"),
        (0x611AC884, "art_menu_str_ids", "table", "ui", "emulator-only", "31-entry Shooting Menu 1 Picture Mode kind=4 str_id table"),
        (0x6114CB18, "art_icon50_ids", "table", "ui", "emulator-only", "31-entry 50x38 ART icon RID table"),
        (0x6114D0F4, "art_icon64_ids", "table", "ui", "emulator-only", "31-entry 64x48 ART icon RID table"),
        (0x6115F1F4, "art_icon44_ids", "table", "ui", "emulator-only", "31-entry 44x32 ART icon RID table"),
        (0x611A4E34, "art_submenu_table_a", "table", "ui", "emulator-only", "ART submenu Layer 1 menu descriptors Table A (43 pages)"),
        (0x611B1ACC, "art_submenu_table_b", "table", "ui", "emulator-only", "ART submenu Layer 1 menu descriptors Table B (43 pages)"),
        (0x61136DF4, "art_submenu_vis_multivar", "table", "ui", "emulator-only", "ART submenu Layer 2 visibility table (12x32B multi-var)"),
        (0x61137314, "art_submenu_vis_base", "table", "ui", "emulator-only", "ART submenu Layer 2 visibility table (16x12B base)"),
        (0x61137764, "art_submenu_vis_var", "table", "ui", "emulator-only", "ART submenu Layer 2 visibility table (27x12B variation)"),
        (0x611326E0, "art_submenu_action_table", "table", "ui", "emulator-only", "ART submenu Layer 3 right-key action dispatch (43x36B)"),
        (0x611BD5B4, "art_popup_grain_desc", "table", "ui", "emulator-only", "Popup descriptor page 405 / Grain"),
        (0x60DDC232, "art_submenu_vis_reader_a", "func", "ui", "emulator-only", "Reads multi-var ART submenu visibility table 0x61136df4"),
        (0x60DDC3CA, "art_submenu_vis_reader_b", "func", "ui", "emulator-only", "Reads variation ART submenu visibility table 0x61137764"),
        (0x604EF1A8, "gamma_curve_table_base", "table", "pipeline", "emulator-only", "Stock 256xu16 base gamma curves (512 B/curve)"),
        (0x6050CE04, "wb_cc_30step_table", "table", "pipeline", "emulator-only", "Color Creator 30-step WB gain table"),
        (0x60559B00, "cap_mode_records_table", "table", "capture", "analysis/guess", "45x48B capture mode records table"),
        (0x6015AAA1, "res_flash_dir_loader", "func", "fileio", "analysis/guess", "Component 0x102 RES_MODE_PIC directory loader"),
        (0x6015B04D, "res_read", "func", "fileio", "analysis/guess", "Flash resource reader res_read(comp_idx, ...)"),
    ]
    for addr, nm, kind, sub, st, note in doc_verified_extra:
        if f"{addr:08x}" in text.lower():
            merge_verified(table, {
                "addr": fmt_addr(addr),
                "name": nm,
                "kind": kind,
                "subsystem": sub,
                "status": st,
                "notes": note,
                "source": "port/docs/address_map.md §2",
                "_prio": 26,
            })


def parse_facts_md(root: Path, table: dict[int, dict[str, Any]]) -> None:
    path = root / "port/docs/FACTS.md"
    text = path.read_text()
    lines = text.splitlines()

    # 1. Core APIs table
    sec = ""
    for line in lines:
        if line.startswith("## "):
            sec = line[3:].strip()
            continue
        if not line.startswith("|"):
            continue
        cols = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cols) < 3 or cols[0] in ("Name", "Hook") or set(cols[0]) <= {"-", ":"}:
            continue
        if sec.startswith("Core APIs"):
            name_col, addr_col, notes_col = cols[0], cols[1], cols[2]
            addrs = expand_hex_tokens(addr_col)
            raw_names = [slugify_name(p) for p in re.split(r"\s*/\s*", name_col.replace("`", ""))]
            st = normalize_status(notes_col, "analysis/guess")
            for i, addr in enumerate(addrs):
                nm = raw_names[i] if i < len(raw_names) else f"api_{addr:08x}"
                merge_verified(table, {
                    "addr": fmt_addr(addr),
                    "name": nm,
                    "kind": infer_kind(nm, "func"),
                    "subsystem": infer_subsystem(nm, addr),
                    "status": st,
                    "notes": re.sub(r"`([^`]*)`", r"\1", notes_col)[:180],
                    "source": "port/docs/FACTS.md:Core APIs",
                    "_prio": 24,
                })
        elif sec.startswith("Hook sites in use"):
            hook_col, site_col, resume_col, status_col = cols[0], cols[1], cols[2], cols[3]
            # Extract site addresses (only from site_col before any "->" target)
            site_lhs = site_col.split("→")[0].split("->")[0]
            addrs = expand_hex_tokens(site_lhs)
            st = normalize_status(status_col, "analysis/guess")
            hook_clean = re.sub(r"`([^`]*)`", r"\1", hook_col)
            hname_base = slugify_name(hook_col).lower()
            is_data_row = "data" in hook_clean.lower()
            for i, addr in enumerate(addrs):
                if addr in table:
                    # Upgrade status on existing verified hook/site without renaming canonical name
                    if STATUS_RANK[st] > STATUS_RANK[table[addr]["status"]]:
                        table[addr]["status"] = st
                    if "port/docs/FACTS.md" not in table[addr].get("source", ""):
                        table[addr]["source"] += ", port/docs/FACTS.md:Hook sites"
                else:
                    nm = hname_base if i == 0 else f"{hname_base}_{i + 1}"
                    if is_data_row:
                        kind = "data"
                    else:
                        kind = "hook"
                        if not nm.endswith("_hook"):
                            nm += "_hook"
                    merge_verified(table, {
                        "addr": fmt_addr(addr),
                        "name": nm,
                        "kind": kind,
                        "subsystem": infer_subsystem(nm, addr),
                        "status": st,
                        "notes": f"{hook_clean} (resume {resume_col.replace('`', '')})"[:200],
                        "source": "port/docs/FACTS.md:Hook sites",
                        "_prio": 20,
                    })

    # 2. Structured FACTS.md prose symbols (each verified to exist in FACTS.md text)
    facts_entries: list[tuple[int, str, str, str, str, str, str | None]] = [
        # (addr, name, kind, subsystem, status, notes, ep7_addr)
        # Boot / Section loader
        (0x6004587A, "wait_section_loaded", "func", "boot", "analysis/guess", "Waits on COPIED bitmask 0xa272e474 for section load", None),
        # ART submenu (#119)
        (0x60E413DE, "group8_state_lookup", "func", "ui", "emulator-only", "Linear search of group-8 UI states by state id", None),
        (0x611822D4, "ui_state_group_table", "table", "ui", "emulator-only", "{group, ptr, count} x 13 state group table", None),
        (0x6117D24C, "group8_state_table", "table", "ui", "emulator-only", "Group-8 state table (421 x 24B {state, type, sid, viewer, label, 0})", None),
        (0x611BD50C, "popup_desc_table", "table", "ui", "emulator-only", "Popup descriptors (115 x 24B), linear search by label", None),
        (0x60E898E0, "popup_desc_lookup", "func", "ui", "emulator-only", "Sole reader of popup_desc_table 0x611bd50c", None),
        (0x61131444, "art_glow_stock_action", "table", "ui", "camera-tested", "Stock action [1,890,0,8,412,0] for Glow (page 412)", None),
        # Job types / classes
        (0x60321CC3, "job_type_get", "func", "pipeline", "analysis/guess", "Returns job type (0x0030 LV, 0x32..35 record, 0x40 recording)", "0x60313931"),
        (0x60366506, "grainy_film_still_gate", "func", "pipeline", "analysis/guess", "Stock Grainy Film still-path gate", None),
        (0x60361941, "job_flag_strip", "func", "pipeline", "analysis/guess", "Job constructor strip clearing 0x80 for 0x1xx/0x4x", "0x60353b15"),
        (0x6036B00D, "lv_soft_focus_stage_a", "func", "pipeline", "emulator-only", "LV Soft Focus C12 stage A (job classes 4..8)", None),
        (0x6036AE94, "lv_soft_focus_stage_b", "func", "pipeline", "emulator-only", "LV Soft Focus C12 stage B", None),
        (0x6036AC36, "sf_still_pass1", "func", "pipeline", "emulator-only", "3-pass still Soft Focus pass 1", None),
        # LV SCP
        (0x60DF9494, "scp_pm_tag_builder", "func", "ui", "emulator-only", "LV SCP Picture Mode tag record builder (panel+2040)", None),
        (0x61152FF8, "scp_pm_value_table", "table", "ui", "emulator-only", "LV SCP Picture Mode value->str table (67 entries)", None),
        (0x60DF955E, "scp_pm_tag_hook", "hook", "ui", "camera-tested", "LV SCP Picture Mode tile tag record builder tail hook", None),
        (0x60DA50C7, "scp_pm_show_hook", "hook", "ui", "camera-tested", "LV SCP Picture Mode tile renderer show hook (ART branch)", None),
        (0x60DA4FE3, "scp_pm_rect_hook", "hook", "ui", "camera-tested", "LV SCP Picture Mode tile widget 202 rect restore hook", None),
        (0x60E775D5, "gui_set_visible", "func", "ui", "emulator-only", "GUI helper set_visible(a0 widget, d0 visible)", None),
        (0x60E77623, "gui_set_icon", "func", "ui", "emulator-only", "GUI helper set_icon(a0 widget, d0 idx, d1 RID)", None),
        (0x60E775F9, "gui_select_icon", "func", "ui", "emulator-only", "GUI helper select_icon", None),
        (0x60DA65D3, "gui_set_icon_style", "func", "ui", "emulator-only", "GUI helper icon style setter", None),
        # Custom Menu / Lowest S/S
        (0x61137A10, "custom_menu_d1_col_rec", "table", "ui", "emulator-only", "Custom Menu D1 column (mode 93) record", None),
        (0x61137A48, "custom_menu_col_table", "table", "ui", "emulator-only", "Custom Menu column table", None),
        (0x61146044, "custom_menu_d1_rows_a", "table", "ui", "emulator-only", "D1 row-info entry A (36B rows)", None),
        (0x61163624, "custom_menu_d1_rows_b", "table", "ui", "emulator-only", "D1 row-info entry B (36B rows)", None),
        (0x611333F4, "custom_menu_ok_kind_4b", "table", "ui", "emulator-only", "Custom Menu OK table kind 0x4b", None),
        (0x61133418, "custom_menu_ok_kind_4c", "table", "ui", "emulator-only", "Custom Menu OK table kind 0x4c", None),
        # Vertical video (#125)
        (0x6006D167, "orientation_getter", "func", "movie", "emulator-only", "EXIF orientation getter (d0=EXIF code; clobbers d0/a0; retf)", "0x6006d157"),
        (0x6203C89C, "orientation_mute", "data", "movie", "emulator-only", "Orientation sensor mute flag", None),
        (0x6203C8A0, "orientation_state", "data", "movie", "emulator-only", "Orientation sensor state (1..4)", None),
        (0x61B21834, "orientation_exif_table", "table", "movie", "emulator-only", "Orientation state 1..4 -> EXIF 1/6/3/8 table", None),
        (0x60536088, "avm_cmd_dispatch_table", "table", "movie", "emulator-only", "AVM command dispatch table {id, case}", None),
        (0x613714D8, "video_tkhd_identity_mat", "table", "movie", "emulator-only", "Video tkhd identity matrix constant", None),
        (0x61307DD1, "video_tkhd_builder", "func", "movie", "emulator-only", "Video MP4/MOV tkhd box builder", None),
        (0x61308AB6, "video_tkhd_serialiser", "func", "movie", "emulator-only", "Video tkhd serialiser (hook @ 0x61308ad0)", None),
        # Movie Log (#124)
        (0x604F57A8, "gamma_table_movie_flat", "table", "movie", "emulator-only", "Hidden Movie Flat (id 2000) gamma LUT", None),
        (0x604F59A8, "gamma_table_movie_omlog", "table", "movie", "emulator-only", "Hidden Movie OM-Log (id 2001) gamma LUT", None),
        (0x604EF3A8, "gamma_table_stock_modes", "table", "pipeline", "emulator-only", "Stock picture-mode gamma tables base", None),
        (0x60361CFA, "movie_log_job_setup", "func", "movie", "analysis/guess", "Zeroes picture params for hidden movie modes 2000/2001", None),
        (0x6033471F, "movie_log_writer_caller", "site", "movie", "analysis/guess", "Sole caller of +929 movie-log writer 0x6031c64e", None),
        (0x6032A54F, "rec68_picmode_writer", "func", "movie", "analysis/guess", "Writes rec68+32 picture mode (0x9481 via 0xa2735508)", None),
        (0x604E3B00, "rec68_prop_ptr_table", "table", "settings", "analysis/guess", "{key, type, ptr} property pointer table", None),
        (0x605374C0, "movie_bitrate_table", "table", "movie", "analysis/guess", "Movie bitrate table (4K UHD cells 0x60537538/48/58)", None),
        (0x60537538, "movie_4k_bitrate_30p", "data", "movie", "analysis/guess", "4K UHD 30p bitrate cell in movie_bitrate_table", None),
        (0x60537548, "movie_4k_bitrate_25p", "data", "movie", "analysis/guess", "4K UHD 25p bitrate cell in movie_bitrate_table", None),
        (0x60537558, "movie_4k_bitrate_24p", "data", "movie", "analysis/guess", "4K UHD 24p bitrate cell in movie_bitrate_table", None),
        (0x603DE91F, "movie_4k_max_bitrate_imm", "site", "movie", "analysis/guess", "ulMaxBitrate ceiling imm32 (105M -> 157.5M for 4K 150M)", None),
        # XPan 65:24 / 21:9 (#38)
        (0x604D1134, "aspect_validator_rec", "table", "capture", "emulator-only", "Aspect sid 270 validator record", None),
        (0x604CDE84, "aspect_stock_values", "table", "capture", "emulator-only", "Stock aspect sid 270 value list [1,3,2,4,9]", None),
        (0x604CE2A8, "aspect_extended_values", "table", "capture", "emulator-only", "Stock run [6,7,1,3,2,4,9] reused for XPan", None),
        (0x6115FAF0, "aspect_main_menu_desc", "table", "ui", "emulator-only", "Aspect main-menu descriptor (list 0x6115f410)", None),
        (0x6115BBFC, "aspect_scp_record", "table", "ui", "emulator-only", "Aspect SCP / Live Control record", None),
        (0x61150084, "aspect_live_ctrl_row16", "table", "ui", "emulator-only", "Aspect Live Control row 16 descriptor", None),
        (0x603FD704, "aspect_capture_w_get", "func", "capture", "emulator-only", "Capture width getter (d0 aspect id, d1 class)", None),
        (0x603FD718, "aspect_capture_h_get", "func", "capture", "emulator-only", "Capture height getter (d0 aspect id, d1 class)", None),
        (0x6053B758, "aspect_capture_w_table", "table", "capture", "emulator-only", "Capture width table (48 B/id, index id-1)", None),
        (0x6053B908, "aspect_capture_h_table", "table", "capture", "emulator-only", "Capture height table (48 B/id, index id-1)", None),
        (0x6053B664, "aspect_orf_frame_jt", "table", "capture", "emulator-only", "ORF AspectFrame jump table (index id-1)", None),
        (0x60245F64, "aspect_lv_ratio_u8_table", "table", "capture", "emulator-only", "LV/AF aspect ratio pair u8 .data table (+2*id)", None),
        (0x604E1FF2, "aspect_lv_ratio_u16_table", "table", "capture", "emulator-only", "LV/AF aspect ratio pair u16 table (+4*(id-1))", None),
        (0x604DB662, "aspect_320x240_bounds_table", "table", "capture", "emulator-only", "320x240 bounds table (+8*id)", None),
        (0x60716F5C, "aspect_af_win_rows_a", "table", "capture", "emulator-only", "AF window rows table A (u16 pairs by id)", None),
        (0x60716F88, "aspect_af_win_rows_b", "table", "capture", "emulator-only", "AF window rows table B (u16 pairs by id)", None),
        (0x60DCF86D, "xpan_af_sel_hook", "hook", "capture", "emulator-only", "XPan Sec 6 AF selector hook", None),
        (0x60DF0298, "xpan_ag1_hook", "hook", "capture", "emulator-only", "XPan Sec 6 AF frame hook 1", None),
        (0x60DF0463, "xpan_ag2_hook", "hook", "capture", "emulator-only", "XPan Sec 6 AF frame hook 2", None),
        (0x60E276E9, "xpan_mt_hook", "hook", "capture", "emulator-only", "XPan Sec 6 metering lookup hook", None),
        (0x60E3075F, "xpan_sv_hook", "hook", "capture", "emulator-only", "XPan Sec 6 selected-point lookup hook", None),
        # Sharpness (#38 / #119)
        (0x602B6F86, "sharp_off_hook", "hook", "capture", "camera-tested", "Stills capture Sharpness getter hook (forced -5 camera-tested)", None),
        # Extended Sec 6 sentinel
        (0x6121C000, "sec6_ext_start", "site", "layout", "camera-tested", "Extended Sec 6 start (0x6121c000..0x6122c000, sentinel E14S)", None),
    ]
    low = text.lower()
    for addr, nm, kind, sub, st, note, ep7_a in facts_entries:
        if f"{addr:08x}" in low:
            entry: dict[str, Any] = {
                "addr": fmt_addr(addr),
                "name": nm,
                "kind": kind,
                "subsystem": sub,
                "status": st,
                "notes": note,
                "source": "port/docs/FACTS.md",
                "_prio": 27,
            }
            if ep7_a:
                entry["ep7_addr"] = ep7_a
            merge_verified(table, entry)


def run_sigfind(root: Path, e140_main_path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Run upstream sigfind.py map offline against E-P7 1.1 and E140 1.1 decoded main."""
    sigfind_py = resolve_input("refs/caduceus-ep7/tools/atlas/sigfind.py", root)
    ep7_main = resolve_input(
        "refs/om-emu/unpacked/E142/OLY_E_142_1100_0000_0000.BIN.blk00000000.OE.0100.bin",
        root,
    )
    ep7_atlas = resolve_input("refs/caduceus-ep7/docs/atlas.json", root)

    for p, label in ((sigfind_py, "sigfind.py"), (ep7_main, "E-P7 1.1 main"), (ep7_atlas, "E-P7 atlas.json")):
        if not p.exists():
            raise FileNotFoundError(f"Missing {label}: {p}")

    sig_cache = root / "tmp/fwcache/ep7_atlas_sigs.cache.json"
    sig_cache.parent.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env["OBJDUMP"] = str(b.OBJDUMP)

    with tempfile.TemporaryDirectory() as td:
        out_path = Path(td) / "cand.json"
        cmd = [
            sys.executable,
            str(sigfind_py),
            "map",
            "--src", str(ep7_main),
            "--dst", str(e140_main_path),
            "--dst-base", "0x60020020",
            "--atlas", str(ep7_atlas),
            "--min-conf", "medium",
            "--cache", str(sig_cache),
            "--out", str(out_path),
        ]
        res = subprocess.run(cmd, env=env, capture_output=True, text=True, check=True)
        if res.stderr.strip():
            for ln in res.stderr.strip().splitlines():
                print(f"[sigfind] {ln}", file=sys.stderr)
        cand_data = json.loads(out_path.read_text())

    ep7_meta: dict[int, dict[str, Any]] = {}
    for sym in json.loads(ep7_atlas.read_text()).get("symbols", []):
        a = int(sym["addr"], 16)
        ep7_meta[a] = sym
    return cand_data.get("candidates", []), {
        "sigfind_stats": cand_data.get("stats", {}),
        "ep7_meta": ep7_meta,
    }


def clean_symbol(sym: dict[str, Any]) -> dict[str, Any]:
    """Emit a deterministic, compact symbol dict with consistent key order."""
    order = (
        "addr", "name", "kind", "subsystem", "verified", "status",
        "sig", "ep7_addr", "method", "score", "confidence", "manual",
        "notes", "source",
    )
    out: dict[str, Any] = {}
    for k in order:
        if k not in sym:
            continue
        v = sym[k]
        if v is None or v == "" or (k == "manual" and not v):
            continue
        out[k] = v
    return out


def compute_stats(symbols: list[dict[str, Any]], xcheck: dict[str, Any] | None = None) -> dict[str, Any]:
    verified = [s for s in symbols if s.get("verified") is True]
    leads = [s for s in symbols if s.get("verified") is not True]
    by_status: dict[str, int] = {}
    for s in symbols:
        st = s.get("status", "unknown")
        by_status[st] = by_status.get(st, 0) + 1
    stats: dict[str, Any] = {
        "total": len(symbols),
        "verified": len(verified),
        "ep7_leads": len(leads),
        "by_status": dict(sorted(by_status.items())),
    }
    if xcheck is not None:
        stats["ep7_crosscheck"] = xcheck
    return stats


def write_atlas(atlas_path: Path, symbols: list[dict[str, Any]], stats: dict[str, Any]) -> None:
    """Write deterministic, one-symbol-per-line JSON (clean diffs, compact size)."""
    cfg = json.loads((ROOT / "port/config/e140.json").read_text())
    ordered = sorted((clean_symbol(s) for s in symbols), key=lambda s: int(s["addr"], 16))
    # Verify uniqueness of addresses
    seen: set[int] = set()
    for s in ordered:
        a = int(s["addr"], 16)
        if a in seen:
            raise AssertionError(f"Duplicate address in atlas: {s['addr']}")
        seen.add(a)

    hdr = {
        "schema": 1,
        "model": cfg["model_id"],
        "firmware": f"{cfg['model_name']} v{cfg['firmware_version']} (main 0x100)",
        "cpu_base": cfg["stock"]["main_base"],
        "main_sha256": cfg["stock"]["main_sha256"],
        "policy": (
            "verified=true entries are E140-verified (camera-tested / emulator-only / analysis/guess). "
            "verified=false (status=ep7-lead) entries are unverified masked-signature leads from E-P7 1.1; "
            "confirm via E140 disassembly before hooking (AGENTS.md Rules 6, 7, 9)."
        ),
        "stats": stats,
    }
    lines = ["{"]
    for k, v in hdr.items():
        lines.append(f" {json.dumps(k)}: {json.dumps(v, separators=(', ', ': '))},")
    lines.append(' "symbols": [')
    for i, sym in enumerate(ordered):
        comma = "," if i + 1 < len(ordered) else ""
        lines.append("  " + json.dumps(sym, separators=(",", ":")) + comma)
    lines.append(" ]")
    lines.append("}")
    atlas_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = atlas_path.with_suffix(".json.tmp")
    tmp.write_text("\n".join(lines) + "\n")
    tmp.replace(atlas_path)


def cmd_seed(atlas_path: Path, root: Path = ROOT, *, min_conf: str = "medium") -> dict[str, Any]:
    # 1. Preserve any manually added verified entries from existing atlas
    preserved_manual: list[dict[str, Any]] = []
    if atlas_path.exists():
        try:
            old = json.loads(atlas_path.read_text())
            for s in old.get("symbols", []):
                if s.get("verified") is True and s.get("manual") is True:
                    preserved_manual.append(s)
        except (OSError, json.JSONDecodeError):
            pass

    # 2. Parse verified E140 symbols from config + docs
    verified: dict[int, dict[str, Any]] = {}
    parse_e140_json(root, verified)
    parse_address_map_md(root, verified)
    parse_facts_md(root, verified)

    for ms in preserved_manual:
        entry = dict(ms)
        entry["_prio"] = 40
        entry["manual"] = True
        merge_verified(verified, entry)

    # 3. Run sigfind.py offline against E-P7 1.1 and E140 1.1
    _, _, e140_main_path = load_e140_main(root)
    candidates, meta = run_sigfind(root, e140_main_path)
    ep7_meta: dict[int, dict[str, Any]] = meta["ep7_meta"]

    rank = {"low": 0, "medium": 1, "high": 2}
    min_r = rank[min_conf]
    accepted = [c for c in candidates if rank.get(c.get("confidence", "low"), 0) >= min_r]

    # 4. Cross-check transferred matches against verified E140 anchors with known ep7_addr
    cand_by_ep7_all = {int(c["ep7_addr"], 16): c for c in candidates}
    cand_by_ep7_acc = {int(c["ep7_addr"], 16): c for c in accepted}
    anchors_in_ep7_atlas = 0
    matched_acc = 0
    exact_acc = 0
    disagreements: list[dict[str, str]] = []
    for e140_a, sym in sorted(verified.items()):
        ep7_s = sym.get("ep7_addr")
        if not ep7_s:
            continue
        ep7_a = int(ep7_s, 16)
        ep7_entry = ep7_meta.get(ep7_a)
        if not ep7_entry or ep7_entry.get("kind") != "func":
            continue
        anchors_in_ep7_atlas += 1
        c = cand_by_ep7_acc.get(ep7_a)
        if c is not None:
            matched_acc += 1
            got = int(c["other_addr"], 16)
            if got == e140_a:
                exact_acc += 1
            else:
                disagreements.append({
                    "name": sym["name"],
                    "ep7_addr": fmt_addr(ep7_a),
                    "expected": fmt_addr(e140_a),
                    "sigfind": fmt_addr(got),
                    "method": c["method"],
                    "confidence": c["confidence"],
                })

    xcheck = {
        "verified_ep7_func_anchors": anchors_in_ep7_atlas,
        "sigfind_matched_med_high": matched_acc,
        "exact_agree": exact_acc,
        "disagree": len(disagreements),
        "accuracy_pct": round(100.0 * exact_acc / matched_acc, 1) if matched_acc else 0.0,
    }
    if disagreements:
        xcheck["disagreements"] = disagreements

    # 5. Deduplicate leads by E140 target address (keep highest score, then struct)
    leads_by_addr: dict[int, dict[str, Any]] = {}
    for c in accepted:
        dst_a = int(c["other_addr"], 16)
        prev = leads_by_addr.get(dst_a)
        if prev is None or (c["score"], c.get("struct", 0.0)) > (prev["score"], prev.get("struct", 0.0)):
            leads_by_addr[dst_a] = c

    # 6. Merge leads into atlas — verified E140 entries ALWAYS win on collision!
    final_map: dict[int, dict[str, Any]] = {}
    for a, sym in verified.items():
        s = dict(sym)
        s.pop("_prio", None)
        final_map[a] = s

    collisions_kept_verified = 0
    added_leads = 0
    for dst_a, c in sorted(leads_by_addr.items()):
        ep7_a = int(c["ep7_addr"], 16)
        em = ep7_meta.get(ep7_a, {})
        if dst_a in final_map:
            # Verified entry ALWAYS wins! Only enrich missing ep7_addr/subsystem/sig.
            collisions_kept_verified += 1
            v = final_map[dst_a]
            if not v.get("ep7_addr"):
                v["ep7_addr"] = fmt_addr(ep7_a)
            if not v.get("subsystem") and em.get("subsystem"):
                v["subsystem"] = em["subsystem"]
            if not v.get("sig") and em.get("sig"):
                v["sig"] = em["sig"]
            continue

        lead_notes = (em.get("notes") or "").strip()
        if len(lead_notes) > 150:
            lead_notes = lead_notes[:147].rstrip() + "..."
        lead: dict[str, Any] = {
            "addr": fmt_addr(dst_a),
            "name": c["name"],
            "kind": "func" if c.get("entry", True) else "site",
            "subsystem": em.get("subsystem") or infer_subsystem(c["name"], dst_a),
            "verified": False,
            "status": "ep7-lead",
            "ep7_addr": fmt_addr(ep7_a),
            "method": c["method"],
            "score": c["score"],
            "confidence": c["confidence"],
            "source": "sigfind:refs/caduceus-ep7/docs/atlas.json",
        }
        if em.get("sig"):
            lead["sig"] = em["sig"][:100]
        if lead_notes:
            lead["notes"] = lead_notes
        final_map[dst_a] = lead
        added_leads += 1

    symbols = list(final_map.values())
    stats = compute_stats(symbols, xcheck)
    stats["collisions_verified_won"] = collisions_kept_verified
    stats["sigfind_total_candidates"] = len(candidates)
    stats["sigfind_med_high_accepted"] = len(accepted)
    write_atlas(atlas_path, symbols, stats)

    print(
        f"Wrote {atlas_path} ({atlas_path.stat().st_size:,} B): "
        f"{stats['total']} symbols ({stats['verified']} verified, {stats['ep7_leads']} ep7-lead, "
        f"{collisions_kept_verified} collisions kept verified)"
    )
    print(
        f"Cross-check vs verified E140 anchors in E-P7 atlas: "
        f"{exact_acc}/{matched_acc} exact ({xcheck['accuracy_pct']}%) "
        f"[out of {anchors_in_ep7_atlas} func anchors; {len(cand_by_ep7_all)} total sigfind candidates]"
    )
    if disagreements:
        for d in disagreements:
            print(f"  DISAGREE {d['name']}: ep7={d['ep7_addr']} expected={d['expected']} sigfind={d['sigfind']} ({d['method']}/{d['confidence']})")
    return stats


def add_or_promote_symbol(
    atlas_path: Path,
    addr: int,
    name: str,
    *,
    kind: str,
    status: str,
    subsystem: str = "",
    sig: str = "",
    notes: str = "",
    source: str = "manual",
) -> dict[str, Any]:
    """Add a new verified E140 symbol or promote an existing lead/symbol to verified."""
    if kind not in VALID_KINDS:
        raise ValueError(f"Invalid kind {kind!r}; expected one of {VALID_KINDS}")
    if status not in VALID_VERIFIED_STATUSES:
        raise ValueError(f"Invalid verified status {status!r}; expected one of {VALID_VERIFIED_STATUSES}")

    if atlas_path.exists():
        data = json.loads(atlas_path.read_text())
        symbols = data.get("symbols", [])
        xcheck = data.get("stats", {}).get("ep7_crosscheck")
    else:
        symbols = []
        xcheck = None

    by_addr = {int(s["addr"], 16): dict(s) for s in symbols}
    prev = by_addr.get(addr)
    entry: dict[str, Any] = {
        "addr": fmt_addr(addr),
        "name": name,
        "kind": kind,
        "subsystem": subsystem or (prev.get("subsystem") if prev else "") or infer_subsystem(name, addr),
        "verified": True,
        "status": status,
        "manual": True,
        "source": source,
    }
    if sig:
        entry["sig"] = sig
    elif prev and prev.get("sig"):
        entry["sig"] = prev["sig"]
    if notes:
        entry["notes"] = notes
    elif prev and prev.get("notes"):
        entry["notes"] = prev["notes"]
    if prev and prev.get("ep7_addr"):
        entry["ep7_addr"] = prev["ep7_addr"]

    by_addr[addr] = entry
    new_symbols = list(by_addr.values())
    stats = compute_stats(new_symbols, xcheck)
    write_atlas(atlas_path, new_symbols, stats)
    return clean_symbol(entry)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--atlas", type=Path, default=DEFAULT_ATLAS, help="Path to e140_atlas.json")
    ap.add_argument("--seed", action="store_true", help="Rebuild e140_atlas.json from docs/config + sigfind (preserving manual verified entries)")
    ap.add_argument("--min-conf", default="medium", choices=("medium", "high"), help="Minimum sigfind confidence to include as ep7-lead")
    ap.add_argument("--add", nargs=2, metavar=("ADDR", "NAME"), help="Add or promote a verified E140 symbol")
    ap.add_argument("--kind", choices=VALID_KINDS, default="func")
    ap.add_argument("--status", choices=VALID_VERIFIED_STATUSES, default="analysis/guess")
    ap.add_argument("--subsystem", default="")
    ap.add_argument("--sig", default="")
    ap.add_argument("--notes", default="")
    ap.add_argument("--source", default="manual")
    args = ap.parse_args()

    if args.seed:
        cmd_seed(args.atlas, ROOT, min_conf=args.min_conf)
        return 0
    if args.add:
        addr = int(args.add[0], 0)
        name = args.add[1]
        sym = add_or_promote_symbol(
            args.atlas,
            addr,
            name,
            kind=args.kind,
            status=args.status,
            subsystem=args.subsystem,
            sig=args.sig,
            notes=args.notes,
            source=args.source,
        )
        print(f"Added/promoted verified symbol: {json.dumps(sym)}")
        return 0

    ap.print_help()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
