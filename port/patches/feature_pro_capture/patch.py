"""Drive modes Pro CapH and Pro CapL: the camera's own Pro Capture (the "Zero Lag" sequence in its code).

The stock firmware has the whole sequence and the two drive rows, but its drive list leaves the rows out. This module lists
them, gives them their icons on the shooting screens, adds the missing handler for the full press in Pro CapH, and tells the
live-view sign (badge.s, drawn by feature_border) when to show the arrows. Max fps, Pre-shutter Frames and the frame limit are
the camera's own settings (sids 1159..1166), see feature_menu_a2.
"""
from __future__ import annotations

import struct

PC_BADGE_AT = 0xA27948FC                       # 1 = arrows on (free: docs/pro_capture.md, RAM)
FIXED_RAM_RANGES = [(0xA27948F8, 0xA27948FA), (0xA27948FC, 0xA27948FD)]
PROP_GETTER = 0x6005E96F

# Take task, command search: cmp a2,d0; bne next; mov a2,d2; bra done
CMD_SITE = 0x60298A4D
CMD_STOCK = bytes.fromhex("f198c906f1daca14")
CMD20_TRIG = 0x602B2411                        # handler 0x602B240E after its `add -4,sp`: mode 2, trigger message
CMD20_STOCK = bytes.fromhex("8002fc82d0de2362cd59c0")

# Drive modes Pro CapH (38) and Pro CapL (39). Stock has their rows (Silent Sequential H / L + sid 1158 = 1) in the MySet
# tables, right after H Silent and L Silent; the camera's own drive tables leave them out. Point both drive descriptors
# {u16 sid, u16 attr, u32 rows, u32 values, u16 bytes, u16 row bytes} at the first MySet table, without its last row (36).
DRIVE_DESCS = (
    (0x604CEED4, 0x604B24BC, 0x604B0910, 17, 0x604B2FFC, 0x604B09C4, 19),
    (0x604CEEE8, 0x604B28FC, 0x604B0954, 16, 0x604B303C, 0x604B09C8, 18),   # the same without value 0
)
DRIVE_VALUES = (0, 12, 30, 1, 31, 38, 11, 23, 32, 39, 5, 17, 33, 4, 16, 34, 24, 25, 35)
# {u32 value, u32 sid that enables, u32 sid that shows}, live table and its copy in the .data image; sids 1195 / 1199 are 0
DRIVE_SHOW = ((0x6113A05C, 38, 1195), (0x6113A068, 39, 1199), (0x60251FD8, 38, 1195), (0x60251FE4, 39, 1199))

# Drive icon on the shooting screens: arrays of {u32 0xffff, 7, 7, bitmap}, one per drive mode; this body ends them at
# value 35, so 36, 39 and 38 fell back to the single-shot icon. {address of the pointer pair (start, end), start, count}.
# The word before the pair is count << 8 | 2. The copies get the missing three (36: 2069, the stock empty bitmap; 39 and
# 38: the Pro CapL / Pro CapH bitmaps of the stock drive list, 6375 / 6374).
DRIVE_ICONS = ((0x610792E0, 0x610752C4, 24), (0x61080224, 0x6107BE00, 24), (0x61083F54, 0x61082DA4, 17),
               (0x61084AAC, 0x6108337C, 17), (0x610D4E94, 0x610D3920, 18), (0x61049018, 0x61048160, 24))
DRIVE_ICONS_NEW = (2069, 6375, 6374)

# Rule conditions {u16 sid, u16 value, u32 0} "sid 1158 = 0", each next to "sid 764 = 1" (silent): the limits of the silent
# modes hold in Pro Cap too, so the condition becomes a second "sid 764 = 1".
SILENT_RULES = (0x6044A5F4, 0x60453B14, 0x604544D4, 0x60454578, 0x60455340)

# d0/d1/a0/a1 are free in both functions.
SRC = f"""
    .equ PC_BADGE_AT,  {PC_BADGE_AT:#x}
    .equ ZL_MODE,      0x6223DED0     /* u8: 0 = plain sequence, 1 = keeps frames before the full press, 2 = full press seen */
    .equ CONT_MODE,    0x6223D97D     /* u8: 3 = silent high speed */
    .equ TAKE_STATE,   0x62234E80     /* u16: state of the take task */
    .equ KEY_HALF,     0xA272BD31     /* u8: 1 = shutter button at least half pressed */
    .text
    .global _start
_start:
/* Live view builds its signs (5 times a second and on every change): the arrows go on once the sequence runs, i.e. after focusing,
 * and stay on until the shutter button is let go. */
    .global pc_lv_tick_cb
pc_lv_tick_cb:
    add   -4, sp
@TICK@    movbu (KEY_HALF), d0
    cmp   1, d0
    bne   .Loff
    mov   0x53F1, d0                 /* sid 1158: 1 in Pro CapH / Pro CapL */
    clr   d1
    mov   0, a0
    call  E140_PROP_GETTER, [d2, d3], 12
    extbu d0
    cmp   1, d0
    bne   .Loff
    movbu (ZL_MODE), d0
    cmp   0, d0
    beq   .Lkeep
    movhu (TAKE_STATE), d0
    add   -14, d0                    /* StlTake 14 .. HsEnd 28 */
    cmp   15, d0
    bcc   .Lkeep
    mov   1, d0
    movbu d0, (PC_BADGE_AT)
.Lkeep:
    ret   [], 4
.Loff:
    clr   d0
    movbu d0, (PC_BADGE_AT)
    ret   [], 4

/* Take task's command search (d0 = the entry's command, a2 = 0xffff, command at (80,sp)): the stock HsCont states have no entry for
 * command 20, the full press, so Pro CapH would save nothing. While it keeps frames (mode 1) in silent high speed (3), run the
 * handler of the Stl / Cont states. After the E-P7's patches/pro_capture (pc_ev); the addresses and the gap are read from E140. */
    .global pc_zl_cmd
pc_zl_cmd:
    cmp   a2, d0
    beq   1f
    jmp   E140_CMD_NEXT
1:  mov   (80, sp), d1
    cmp   20, d1
    bne   2f
    movbu (ZL_MODE), d1
    cmp   1, d1
    bne   2f
    movbu (CONT_MODE), d1
    cmp   3, d1
    bne   2f
    mov   0x53F1, d0
    clr   d1
    mov   0, a0
    call  E140_PROP_GETTER, [d2, d3], 12
    extbu d0
    cmp   1, d0
    bne   2f
    call  E140_CMD20_TRIG, [], 4
    mov   d0, d2
    jmp   E140_CMD_DONE
2:  mov   a2, d2
    jmp   E140_CMD_DONE
"""
SYMS = {"E140_PROP_GETTER": PROP_GETTER, "E140_CMD_NEXT": 0x60298A55, "E140_CMD_DONE": 0x60298A67, "E140_CMD20_TRIG": CMD20_TRIG}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_pro_capture: needs feature_sec1_ext and layout v2")
    if "feature_border" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_pro_capture: needs feature_border (draws the arrows)")
    base = int(cfg["stock"]["main_base"], 16)
    high_res = "feature_high_res" in helpers.get("selected_modules", ())    # it has drive modes 36 and 37, which look like 30 and 35

    def stock(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base : addr - base + n])

    asm = helpers["assemble_asm"]
    syms_in, src = dict(SYMS), SRC.replace("@TICK@", "    call  HR_OFF, [], 8\n" if high_res else "")
    if high_res:
        syms_in["HR_OFF"] = helpers["symbols"]["hr_off"]
    size = len(asm(src, alloc.start, syms_in, audit=False)[0])
    at = alloc.allocate("feature_pro_capture", size, align=4)
    blob, syms = asm(src, at, syms_in, audit=False)
    for name in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[name](blob, at, "feature_pro_capture")
    if len(blob) != size or stock(at, size) != b"\xff" * size:
        raise RuntimeError("feature_pro_capture: Section 1 extension range is not free")
    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
              "why": f"feature_pro_capture: arrows on / off, full press in Pro CapH ({size} B, Sec 1 ext)"}]
    allowlisted = []

    def put(addr: int, old: bytes, new: bytes, why: str) -> None:
        actual = stock(addr, len(old))
        if actual != old or len(new) != len(old):
            raise RuntimeError(f"feature_pro_capture: {why} @{addr:#x} stock {actual.hex()} != {old.hex()}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": old.hex(), "new": new.hex(),
                      "why": f"feature_pro_capture: {why}"})
        allowlisted.append((addr, addr + len(old)))

    if stock(CMD20_TRIG, len(CMD20_STOCK)) != CMD20_STOCK:
        raise RuntimeError("feature_pro_capture: the handler of take command 20 is not as studied")
    put(CMD_SITE, CMD_STOCK, b"\xdc" + struct.pack("<i", syms["pc_zl_cmd"] - CMD_SITE) + b"\xcb" * 3,
        "take task command search -> pc_zl_cmd (full press in Pro CapH)")
    for desc, r0, v0, n0, r1, v1, n1 in DRIVE_DESCS:
        rows_old = {struct.unpack("<I", stock(v0 + 4 * k, 4))[0]: stock(r0 + 64 * k, 64) for k in range(n0)}
        vals = struct.unpack(f"<{n1}I", stock(v1, 4 * n1))
        rows_new = {v: stock(r1 + 64 * k, 64) for k, v in enumerate(vals)}
        if vals != DRIVE_VALUES[-n1:] or set(vals) - set(rows_old) != {38, 39} or any(rows_new[v] != b for v, b in rows_old.items()):
            raise RuntimeError(f"feature_pro_capture: drive table {desc:#x} is not as studied")
        for v, like in ((38, 31), (39, 32)):
            if rows_new[v] != rows_new[like][:36] + struct.pack("<I", 1) + rows_new[like][40:]:
                raise RuntimeError(f"feature_pro_capture: drive row {v} is not row {like} with sid 1158 = 1")
        if high_res:                             # its copies of these tables, with drive modes 36 and 37
            r1, v1, n1 = (x + y for x, y in zip(helpers["drive_tables"], (0, 0, 0) if n1 == 19 else (64, 4, -1)))
        put(desc + 4, struct.pack("<IIHH", r0, v0, 64 * n0, 64), struct.pack("<IIHH", r1, v1, 64 * n1, 64),
            f"drive descriptor: {n0} -> {n1} rows (+ Pro CapH after H Silent, Pro CapL after L Silent)")
    for addr, value, sid in DRIVE_SHOW:
        put(addr, struct.pack("<3I", value, 0, sid), struct.pack("<3I", value, 0, 0), f"drive list: show value {value}")
    icon = lambda rid: struct.pack("<4I", 0xFFFF, 7, 7, rid)
    new_icons = (2017, *DRIVE_ICONS_NEW[1:], 2022) if high_res else DRIVE_ICONS_NEW      # 36 and 37 look like 30 and 35
    more = len(new_icons)
    lists = []
    for pair, start, n in DRIVE_ICONS:
        old = stock(start, 16 * n)
        if old[:16] != icon(502) or old[-16:] != icon(2022) or any(old[k:k + 12] != icon(0)[:12] for k in range(0, 16 * n, 16)):
            raise RuntimeError(f"feature_pro_capture: drive icon list {start:#x} is not as studied")
        lists.append(old + b"".join(map(icon, new_icons)))
    icons_at = alloc.allocate("feature_pro_capture drive icons", sum(map(len, lists)), align=4)
    cursor = icons_at
    for (pair, start, n), new in zip(DRIVE_ICONS, lists):
        put(pair - 4, struct.pack("<3I", n << 8 | 2, start, start + 16 * n),
            struct.pack("<3I", (n + more) << 8 | 2, cursor, cursor + len(new)), f"drive icon list {start:#x}: {n} -> {n + more} icons")
        cursor += len(new)
    if stock(icons_at, cursor - icons_at) != b"\xff" * (cursor - icons_at):
        raise RuntimeError("feature_pro_capture: Section 1 extension range for the drive icons is not free")
    edits.append({"kind": "0x100", "addr": f"0x{icons_at:08x}", "expect": "ff" * (cursor - icons_at), "new": b"".join(lists).hex(),
                  "why": f"feature_pro_capture: drive icon lists with Pro CapL / Pro CapH ({cursor - icons_at} B)"})
    for addr in SILENT_RULES:
        around = stock(addr - 8, 24)
        if struct.pack("<2HI", 764, 1, 0) not in (around[:8], around[16:]):
            raise RuntimeError(f"feature_pro_capture: rule condition {addr:#x} is not next to 'silent'")
        put(addr, struct.pack("<2HI", 1158, 0, 0), struct.pack("<2HI", 764, 1, 0), "silent-mode rule also in the Pro Cap drive modes")

    return {"name": "feature_pro_capture", "edits": edits, "allowlisted_sites": allowlisted,
            "symbols": {k: hex(syms[k]) for k in ("pc_lv_tick_cb", "pc_zl_cmd")}}
