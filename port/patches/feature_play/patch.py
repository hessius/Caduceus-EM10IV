"""Card-scripted key presses (`EM10MOD/PLAY.TXT`, --play; issue 199, port/docs/v0.5.4_key_press.md section 5).

Opt-in, OFF by default, emulator-only. One blob in the Section 1 extension (`reloc1`), no new hook site. The start step
is chained into sd_loader's do_debug (HLS task, behind its gate); the player runs from the one-shot timer (interrupt).
State: heap block Q, byte P+253 of sd_loader's block, and one pointer in main .bss padding.
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = 0x60020020
PL_PTR = 0xA27948EC               # u32: heap block Q; .bss padding below feature_high_res (reservations.json)
FIXED_RAM_RANGES = [(PL_PTR, PL_PTR + 4)]
SUBAPP_MGR = 0x6233A3A0           # as feature_trace: +76 -> active SubApp, u16 state at +172
UIIN_SET = 0x60116A27             # uiin_set_code   (e140_atlas.json)
UIIN_DIAL = 0x601164A9            # uiin_dial
UIIN_STATE = 0x60116927           # uiin_state
TIMER_ONCE = 0x6006B013           # timer_once
CL_FIRST = 0x61228C00             # feature_crash_log


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_play: needs feature_sec1_ext and layout v2")
    if "feature_sd_loader" not in selected:
        raise RuntimeError("feature_play: needs feature_sd_loader (start step runs behind its gate)")

    src = (HERE / "play.s").read_text()
    svc = cfg["services"]
    syms = {
        "E140_PL_PTR": PL_PTR,
        "E140_SUBAPP_MGR": SUBAPP_MGR,
        "E140_UIIN_SET": UIIN_SET,
        "E140_UIIN_DIAL": UIIN_DIAL,
        "E140_UIIN_STATE": UIIN_STATE,
        "E140_TIMER": TIMER_ONCE,
        "E140_MALLOC": svc["malloc"],
        "E140_FREE": svc["free"],
        "E140_FOPEN": svc["fopen"],
        "E140_FCLOSE": svc["fclose"],
        "E140_FREAD": svc["fread"],
        "E140_FWRITE": svc["fwrite"],
        "E140_PL_NEXT": CL_FIRST,       # placeholder; finalize() relinks to cl_first or sd_loader's debug_log
    }
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_play", size, align=32)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["pl_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_play")
    if len(blob) != size or main_dec[at - BASE:at - BASE + size] != b"\xff" * size:
        raise RuntimeError("feature_play: Section 1 extension range is not free")

    edit = {"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
            "why": f"feature_play: card-scripted key presses in the Section 1 extension ({size} B)"}

    def finalize(all_edits: list[dict], _main: bytes) -> list[dict]:
        nxt = CL_FIRST if "feature_crash_log" in selected else helpers["symbols"]["debug_log"]
        linked = asm(src, at, dict(syms, E140_PL_NEXT=nxt), audit=False)[0]
        if len(linked) != size:
            raise RuntimeError("feature_play: size changed on relink")
        mine = [e for e in all_edits if e["kind"] == "0x100" and int(e["addr"], 16) == at]
        if len(mine) != 1:
            raise RuntimeError("feature_play: own edit not found")
        mine[0]["new"] = linked.hex()
        return all_edits

    return {
        "name": "feature_play",
        "edits": [edit],
        "allowlisted_sites": [],
        "symbols": {"pl_start_stub": hex(sym["pl_start_stub"]), "pl_tick": hex(sym["pl_tick"])},
        "metadata": {"play": {"ptr": hex(PL_PTR), "start": hex(sym["pl_start_stub"]), "tick": hex(sym["pl_tick"]), "size": size}},
        "finalize": finalize,
    }
