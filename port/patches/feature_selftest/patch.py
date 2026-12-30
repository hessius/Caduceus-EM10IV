"""On-camera self-test (`EM10MOD/SELFTEST.TXT`, --selftest; port/docs/v0.5.2_selftest.md).

Code, strings and the checksum table sit in the Section 1 extension (read-only at run time). sd_loader calls
`st_run` from its Section 3 tail (ENABLE_SELFTEST); nothing runs unless SELFTEST.TXT already exists on the card.
The table is filled by `finalize`, which build_modules calls after section_gate, so it covers every byte the
build changed (gates included) except the table itself.
"""
from __future__ import annotations

import re
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020
CA_GET_SETTING = 0x60CCC25C
PROP_GETTER = 0x6005E96F                  # d0 key, d1 idx, a0 0; lock-free (feature_nf_look uses it)
CA_STATE_ADDR = 0x61BFE2CC                # u16 CA state (CA object 0x61bfe220 + 172; docs/v0.5.2_buttons.md section 3)
KEY_STATE = 0x60116927                    # d0 = 0x400: 1 = no USB cable (feature_screenshot asks it the same way)
# sids whose setting getter returns a display code, not a list value: read the raw property (key, index 0) instead
# 476 = property 0xddf1 holds the AE BKT frame count (the setting getter shows a code), 477 = step in 1/256 EV
RAW_PROP = {172: 0x9A9A, 476: 0xDDF1, 477: 0xDE0A}
# (sid, stock validator record {u16 sid, u16 attr, u32 list, u32 alt, u16 bytes, u16 elem size 1|2} or the tuple of
# accepted values for a record the module carries itself, modules the line needs). Feature modules repoint the record lists (btn_fn actions, border, ir_swap, iso_floor); the list is read
# from RAM at run time, so the accepted values are whatever this build offers.
SIDS = ((572, 0x604CFF8C, ()), (573, 0x604CFF78, ()),
        (789, 0x604D2DE0, ("feature_movie_s2",)),          # Shutter Function, 0/1
        (878, 0x604D19CC, ("feature_border",)),            # Frame Effect
        (880, 0x604D1918, ("feature_ir_swap", "feature_btn_fn", "feature_art_ux")),   # IR toggle build only, 0/1
        (172, 0x604D070C, ("feature_iso_floor",)),          # ISO-Auto Default, sid 6 list from LOW
        (605, (0, 1), ("feature_ae_bkt",)),                # Bracketing on/off
        (476, (0, 3, 5), ("feature_ae_bkt",)),             # AE BKT frames (3 at boot; reads 0 outside P/A/S/M)
        (477, (0, 85, 128, 170, 256), ("feature_ae_bkt",)),  # step: picker values, 1/2 EV (analysis/guess), 0 as 476
        *((s, (0, 1), ("feature_myset_recall",)) for s in range(3000, 3008)))   # MySet registered flags
TAB_MAX = 320
MAX_FAIL = 16            # st.s: range FAIL lines printed
TEXT_MAX = 4095          # st.s RB - 1
MERGE_GAP = 16


def _region(a: int, b: int, regions):
    return next((i for i, (lo, hi) in enumerate(regions) if lo <= a and b <= hi), None)


def _spans(img_edits: list[tuple[int, int]], regions, barrier: int) -> list[list[int]]:
    """4-aligned [start, end, region] spans: merged within one loaded region only (gaps are not loaded)."""
    out: list[list[int]] = []
    for a, b in sorted(img_edits):
        reg = _region(a, b, regions)
        if reg is None:
            raise RuntimeError(f"feature_selftest: edit {a:#x}..{b:#x} is outside every loaded section")
        a, b = a & ~3, (b + 3) & ~3
        if out and out[-1][2] == reg and a - out[-1][1] <= MERGE_GAP and not out[-1][1] <= barrier < a:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b, reg])
    while len(out) > TAB_MAX:
        gaps = [(out[i + 1][0] - out[i][1], i) for i in range(len(out) - 1) if out[i][2] == out[i + 1][2] and not out[i][1] <= barrier < out[i + 1][0]]
        if not gaps:
            raise RuntimeError("feature_selftest: cannot reduce the range table")
        _, i = min(gaps)
        out[i][1] = out[i + 1][1]
        del out[i + 1]
    return out


def _sum(img: bytes, a: int, b: int) -> tuple[int, int]:
    s = t = 0
    for (w,) in struct.iter_unpack("<I", img[a - BASE:b - BASE]):
        s = (s + w) & 0xFFFFFFFF
        t = (t + s) & 0xFFFFFFFF
    return s, t


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = helpers.get("selected_modules", ())
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_selftest: needs feature_sec1_ext and layout v2")
    if "feature_sd_loader" not in selected:
        raise RuntimeError("feature_selftest: needs feature_sd_loader (caller, state block P, looks_check)")
    import section_gate as g

    tag = helpers.get("release_tag") or "dev"
    if not re.fullmatch(r"[A-Za-z0-9._+-]{1,48}", tag):
        raise RuntimeError(f"feature_selftest: unusable build tag {tag!r}")
    checked = [(s, rec) for s, rec, need in SIDS if set(need) <= set(selected)]
    sids, recs = [], []
    for s, rec in checked:
        if isinstance(rec, tuple):                 # own record, same layout as the stock ones, u16 list
            recs.append(f"    .balign 4\nst_r{s}: .short {s}, 0\n    .long st_l{s}, 0\n    .short {2 * len(rec)}, 2\n"
                        f"st_l{s}: .short {', '.join(map(str, rec))}")
            rec = f"st_r{s}"
        else:
            rec = f"{rec:#x}"
        sids.append(f"    .short {s}, {RAW_PROP.get(s, 0):#x}\n    .long {rec}")
    sids, recs = "\n".join(sids), "\n".join(recs)
    src = (HERE / "st.s").read_text().replace("@BUILD@", tag).replace("@SIDS@", sids).replace("@RECS@", recs)
    for sid, rec in checked:
        if isinstance(rec, tuple):
            continue
        if struct.unpack_from("<H", main_dec, rec - BASE)[0] != sid:
            raise RuntimeError(f"feature_selftest: validator record {sid} at {rec:#x} is not stock")
    ram, svc = cfg["ram_slots"], cfg["services"]
    syms = {
        "E140_COPIED": ram["copied_bitmask"], "E140_MALLOC": svc["malloc"], "E140_FREE": svc["free"],
        "E140_FOPEN": svc["fopen"], "E140_FCLOSE": svc["fclose"], "E140_FREAD": svc["fread"],
        "E140_FWRITE": svc["fwrite"], "E140_CA_GET_SETTING": CA_GET_SETTING, "E140_PROP_GETTER": PROP_GETTER,
        # placeholders; finalize() links the real sd_loader labels
        "E140_LOOKS_CHECK": 0x605B1900,
        "E140_NEXT": 0x61228C00 if "feature_crash_log" in selected else 0x605B1900,
        "ENABLE_CRASH_MARKS": int("feature_crash_log" in selected),
        "ENABLE_BKT_INFO": int("feature_ae_bkt" in selected),
        "ENABLE_MYSET_INFO": int("feature_myset_recall" in selected),
        "ENABLE_MIX_INFO": int("feature_mix_scale" in selected),
        "MIX_BUILD_MAX": 2 if "feature_mix_scale2" in selected else 1,
        "ENABLE_SHOT_INFO": int("feature_screenshot" in selected),
        "E140_KEY_STATE": KEY_STATE,
        "ENABLE_CA_INFO": int("feature_btn_fn" in selected),
        "E140_CA_STATE_ADDR": CA_STATE_ADDR,
        "SHOT_STP": helpers["load_module"]("feature_screenshot").STP,
    }
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_selftest", size, align=32)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["st_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_selftest")
    tab = sym["st_tab"]
    if len(blob) != size or at + size - tab != 4 + 16 * TAB_MAX or main_dec[at - BASE:at - BASE + size] != b"\xff" * size:
        raise RuntimeError("feature_selftest: blob layout or Section 1 extension range is wrong")
    edit = {"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
            "why": f"feature_selftest: on-camera self-test + checksum table in the Section 1 extension ({size} B)"}
    meta: dict = {}

    def finalize(all_edits: list[dict], main: bytes) -> list[dict]:
        real = helpers["symbols"].get("looks_check")
        if real is None:
            raise RuntimeError("feature_selftest: sd_loader exported no looks_check")
        if "feature_trace" in selected:
            nxt = int(helpers["symbols"]["tr_flush_stub"], 16)
        elif "feature_play" in selected:
            nxt = int(helpers["symbols"]["pl_start_stub"], 16)
        else:
            nxt = 0x61228C00 if "feature_crash_log" in selected else helpers["symbols"]["debug_log"]
        linked = asm(src, at, dict(syms, E140_LOOKS_CHECK=real, E140_NEXT=nxt), audit=False)[0]
        if len(linked) != size:
            raise RuntimeError("feature_selftest: size changed on relink")
        mine = [e for e in all_edits if e["kind"] == "0x100" and int(e["addr"], 16) == at]
        if len(mine) != 1:
            raise RuntimeError("feature_selftest: own edit not found")
        exts = [e for _s, e in sorted(g.SECTION_EXTS.items()) if e[2] in selected]
        regions = [(0x60020020, g.HEAD_END)] + [
            (lo, max([hi] + [x[1] for x in exts if x[0] == hi])) for lo, hi in g.SECTIONS.values()]
        img = bytearray(main)
        spans, skipped = [], []
        for e in all_edits:
            if e["kind"] != "0x100":
                continue
            a, new = int(e["addr"], 16), bytes.fromhex(e["new"])
            if a == at:
                new = linked
                spans.append((a, tab))             # everything but the table
            elif _region(a, a + len(new), regions) is not None:
                spans.append((a, a + len(new)))
            elif set(bytes.fromhex(e["expect"])) != {0xFF}:
                # a stock data edit outside every section_end (feature_lcd_tint's panel table): what RAM holds there
                # on the camera is unknown, so it is not checked rather than risk a false FAIL
                skipped.append([f"0x{a:08x}", len(new)])
            else:
                raise RuntimeError(f"feature_selftest: new code/data at {a:#x} is outside every loaded section")
            img[a - BASE:a - BASE + len(new)] = new
        rows = [(a, (b - a) // 4, *_sum(bytes(img), a, b)) for a, b, _r in _spans(spans, regions, tab)]
        if any(a < tab + 4 + 16 * TAB_MAX and a + 4 * n > tab for a, n, _s, _t in rows):
            raise RuntimeError("feature_selftest: a range covers the table")
        table = struct.pack("<I", len(rows)) + b"".join(struct.pack("<4I", *r) for r in rows)
        table = table.ljust(4 + 16 * TAB_MAX, b"\0")
        # worst case report: header + fixed lines + every range failing + sid lines + readback + RESULT
        worst = 110 + 60 + min(len(rows), MAX_FAIL) * 76 + 48 + 64 + len(checked) * 32 + 40 + 60 + 2 * 32 + (48 if "feature_mix_scale" in selected else 0) + (84 if "feature_screenshot" in selected else 0) + (40 if "feature_btn_fn" in selected else 0)
        if worst > TEXT_MAX:
            raise RuntimeError(f"feature_selftest: report could reach {worst} B")
        mine[0]["new"] = (linked[:tab - at] + table).hex()
        meta["ranges"] = [[f"0x{a:08x}", 4 * n, f"0x{s:08x}", f"0x{t:08x}"] for a, n, s, t in rows]
        meta["skipped"] = skipped
        meta["table"] = f"0x{tab:08x}"
        meta["sids"] = [s for s, _rec in checked]
        return all_edits

    return {
        "name": "feature_selftest",
        "edits": [edit],
        "allowlisted_sites": [],
        "symbols": {"st_run": hex(sym["st_run"]), "st_tab": hex(tab)},
        "metadata": {"selftest": meta},
        "finalize": finalize,
    }
