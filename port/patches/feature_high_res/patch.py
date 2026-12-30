"""High Res Shot and Live ND Shooting (`--high-res`): an 80 MP ORF, or 2, 4 or 8 averaged shots, from one press on a tripod. The camera's own 8-frame sensor-shift burst,
which this body has but never starts, and our own merge on its CPUs. layer.s: hooks; merge.s: merge, display, file. port/docs/high_res.md.

From the E-P7's patches/high_res (caduceus-ep7, Apache-2.0; NOTICE). Every site below was found again in the E140 image and is
checked byte for byte; code and tables go to the Section 1 extension, which is copied before every hook site's section.
"""
from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent

HR_B = 0xA27948F4                                # u32, pointer to the block (free bytes: docs/high_res.md, RAM)
FIXED_RAM_RANGES = [(0xA27948F3, 0xA27948F8)]   # HR_MODE, HR_B
EQU = {
    "HR_MODE": 0xA27948F3, "TK_FCNT": 0x6223D958, "SR_TAB": 0x601A9A7C,
    "HR_B": HR_B, "HR_MAGIC": 0x34455248, "HR_HEAP_LO": 0xA1DD8D40, "HR_HEAP_HI": 0xA1E85800,   # malloc's 16 KB class (0x600227DD)
    "B_RMODE": 1024, "B_BOPEN": 1028, "B_T_L4": 1032, "B_PATH": 1044, "B_PATH_END": 1068, "B_ONE": 1072, "B_QUAL": 1076, "B_MAGIC": 1080,
    "HR_OV_FLAG": 0xA26FFA84, "HR_OV_TABLE": 0xA2707A88, "HR_OV_ENTRY": 0xA2707A88 + 8 * (0xF0C1 >> 4),
    "HR_SEQATT": 0x61FACD98, "HR_SHTYPE": 0x61FA7504, "HR_POOLNAME": 0x6053B458, "HR_CANCEL0": 0xA26A0600, "HR_FRAMES1": 0x6223D050,
    "HR_DRIVES_NEG": -0xA278538C & 0xFFFFFFFF, "HR_NEXTFILE": 0xA2785392, "HR_VRAM2_BASE": 0x62469150, "HR_VRAM2": 0x62469160,
    "HR_MBX_REC": 0x60040D42,
    "TK_CMODE": 0x6223D97D, "TK_PREQ": 0x6223CE44, "TK_HELDQ": 0x6223DF5C, "TK_NREQ": 0x6223CE38, "TK_PEND7": 0x6223E1FC, "TK_ABORT": 0x6223E1F8,
}
SYMS = {
    "E140_gr_level": 0x60B8EE50,                 # feature_grain CODE_AT: its first function (hr_grain is called by that module only)
    "E140_malloc": 0x60022782, "E140_sid_get": 0x602DA97C, "E140_fget": 0x607F2719, "E140_ovclr": 0x6005DABD, "E140_getter": 0x6005E96F,
    "E140_dly": 0x600313EF, "E140_isrs": 0x6029D411, "E140_cmbrel": 0x6090F76A, "E140_grp": 0x603E8C59, "E140_uisv": 0x607F37E0,
    "E140_hct": 0x602AFDD8,
    "E140_palloc": 0x603F9954, "E140_pfree": 0x603F99F3, "E140_fopen": 0x60634D6B, "E140_fclose": 0x60634D74, "E140_fwrite": 0x60634DF0,
    "E140_dmacp": 0x6035F5BA, "E140_rcomp": 0x60BB33F8, "E140_rwto": 0x60BB34DF, "E140_mbxref": 0x6003483E, "E140_npath": 0x60615C98,
    "E140_grect": 0x60D0E32E, "E140_gcopy": 0x60D0E43D, "E140_ostart": 0x6079BA4B, "E140_oend": 0x6079BAC0, "E140_orient": 0x6006D167,
    "E140_creq": 0x60056716, "E140_bcomb": 0x60360237, "E140_shstate": 0x6076A62B, "E140_ctlrel": 0x6090F8C5,
}
# Hooks: site, stock bytes, our label, {resume labels}. Each becomes `jmp label` and nops; "call" keeps the call's register list.
HOOKS = (
    (0x603F3698, "f1ec00fa509f15", "hr_h", {"hback": 0x603F369F}, "record layer: the image processor's parameters"),
    (0x603EE40F, "00fa128800", "hr_j", {"jback": 0x603EE414}, "record layer: a save job's set-up"),
    (0x603F8F8C, "5f08fad3ed5d", "hr_r", {"kback": 0x603F8F92}, "record set-up"),
    (0x6062FA30, "580cfce00000ffff", "hr_fo", {"foback": 0x6062FA38}, "FILECLBK's dispatcher: the picture's path"),
    (0x602AA5F9, "a001c9049a00", "hr_ga", {"gaback": 0x602AA5FF, "gacall": 0x602AA658}, "frame manager: allocation from group 0x4F00"),
    (0x602AAA85, "c91a00ddd1e11300c024", "hr_gb", {"gbback": 0x602AAA8F, "gbelse": 0x602AAA9F}, "frame manager: query of group 0x4F00"),
    (0x602B4015, "fca05cdf2362", "hr_c", {"cback": 0x602B401B}, "take sequencer: frame limit 8"),
    (0x602B2490, "a011c914fcacf8e12362", "hr_e17", {"e17back": 0x602B249A, "e17skip": 0x602B2534, "e7": 0x602B24A6, "e7keep": 0x602B24BF},
     "take sequencer: shutter button let go during the burst"),
    (0x602B01BA, "fcac58d92362a008", "hr_fc", {"fcback": 0x602B01C2}, "take sequencer: end of the burst after 2, 4 or 8 frames"),
    (0x602B0113, "fca87dd92362", "hr_is", {"isback": 0x602B0119, "isnow": 0x602B0125}, "take sequencer: no stabiliser move after a frame with ND"),
    (0x6011596A, "fcd17c9a1a60", "hr_sr", {"srback": 0x60115970}, "stabiliser: position of a frame of the burst"),
    (0x602B38A1, "ddceb0daffc00c", "hr_dl", {"dlback": 0x602B38A8}, "take parameters: start delay"),
    (0x602AC937, "fca87dd92362", "hr_tk", {"tkback": 0x602AC93D}, "StlRdy2: start delay with countdown"),
    (0x6093B750, "fa23cc02dd1640fdfff024", "hr_cl", {"clback": 0x6093B75B, "clskip": 0x6093B7BB}, "recording done, without a combined shot"),
    (0x6076B2FF, "fc810475fa61", "hr_st", {"stback": 0x6076B305}, "shooting type set: One Touch WB is no burst"),
    (0x60DF2BEF, "a018c80da019c809a023c805cc7302", "hr_ct", {"ctyes": 0x60DF2BFE, "ctno": 0x60DF2E6E}, "drive list: the custom timer's settings also for 37"),
    (0x60DDE9B0, "5804a001c913", "hr_ls", {"lshide": 0x60DDE9B6, "lsshow": 0x60DDE9C7}, "drive list: ours instead of Silent Single and Silent Custom Timer"),
)
SID_SITE, SID_OLD, SID_NEXT = 0x6092E1F1, "dd8bc79aff0004", "a001c91c"      # JudgeSeqAtt: call sid_get after `mov 758,d0`
CALLS = (                                        # stock calls pointed at our label, which has the same frame: site, stock bytes, label
    (0x60929A84, "dda70be4ff8014", "hr_pb", "end of paint black: a High Res sequence without a combined shot ends as a normal one"),
    (0x60955A99, "dd2c9efbffa00c", "hr_rl", "sequence broken off: no combined-shot controller to let go"),
)
WORDS = (                                        # code pointers in tables: address, stock target, our label
    (0x60439D04, 0x602AFDD8, "hr_hct", "sequencer state HsContTake: a frame of a burst begins"),
    (0x60ABC97C, 0x607F37E0, "hr_sv", "UI settings model: value write"),
)
DATA = (                                         # address, stock, new
    (0x602A7F43, "a004", "a008", "take proxy: up to 8 take requests"),
    (0x602A74F4, "2cbb004204fcdd9ccd2362800481", "807b4204fcdd08ce236285048008", "take proxy: request queue, 8 entries in the end of the second queue"),
    (0x602A7520, "8019", "8011", "take proxy: second queue, 17 entries"),
    # the UI takes setting 867 (High Res JPEG sizes, which this body cannot develop) as the quality in this drive mode
    (0x60DE3540, "2e6303", "2e0a00", "quality in the High Res drive: setting 10"),
    (0x60DE4175, "2c6303", "2c0a00", "quality in the High Res drive: setting 10"),
    (0x60DDC84E, "2c6303", "2c6203", "quality in the High Res drive: setting 866"),
    (0x60E6ACFA, "2c6303", "2c6203", "quality in the High Res drive: setting 866"),
    (0x60CE0AFB, "2e6303", "2e6203", "quality in the High Res drive: setting 866"),
)
# Drive modes 36 and 37 stand for Silent Single (30) and Silent Custom Timer (35) while High Res Shot or Live ND Shooting is on: they look the
# same, but the burst needs a sequential row. Both are Silent Sequential H's with 12 / 13 in the unused self-timer seconds (sid 87). Copies of the
# MySet tables; their own row for 36 sets sid 758, with which the stock record layer starts a combine this body does not have. A search that finds
# no row returns the last one, so that stays 35, as stock. feature_pro_capture points the camera's drive descriptors at our tables.
HR, HR_TIMER, ROWS, VALUES, N = 36, 37, 0x604B2FFC, 0x604B09C4, 20
ROW_STOCK, ROW_LIKE = (1, 2, 1, 0, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0), 31
MYSET_DESC = 0x604CEF24                          # {u16 sid 3568, u16 0x80, rows, values, u16 bytes, u16 64}: the one other use of these tables
# The camera's rules for a setting: {u16 sid, u16 0xC80, rules, n, 0, 0}; a rule {conditions {u16 sid, u16 value, u32 0}, n, map {u16 value, s16 becomes}, n}.
# The first rule whose conditions hold decides, by its map, what each value becomes; the value stored stays, and a value that changes is grey.
RULES_DRIVE, RULES_QUALITY, NMAP = (0x604675BC, 3281, 0x604490BC, 60), (0x604670A8, 10, 0x6044685C, 30), 19
RULE_AT = 58                                     # ours before the two general ones
ACTIVE = (((775, 1), (605, 0)), ((875, 1), (24, 5), (605, 0)), ((875, 1), (24, 6), (605, 0)))      # layer.s, hr_want
OURS = (((1487, 1), (87, 12)), ((1487, 1), (87, 13)))                                              # drive 36, 37
# Which rules are gone through again after a write: {u16 sid, u16 0, settings (u16), n}, 139 entries; addresses and counts in the code. The quality
# follows the drive mode, so it comes after it wherever the drive mode is in a list.
DEPENDS = (0x60468288, 139, (0x602C2D9B, 0x602C2E35), ((0x602C2DA2, "2c8b00", "2c8d00"), (0x602C2E44, "facb8b00", "facb8d00")))
TIMERS = (24, 25, 35, HR_TIMER)                  # the custom timers become 37, all others 36
NAMES = ((0x611489F4, HR_TIMER, 19, 17), (0x611489FC, HR, 18, 12))     # {drive mode, number of its name}: 18 is "High Res Shot"; 12, 17 those of 30, 35
TIMER_KEY = (0x6116A914, 0x6116A904, (24, 25, 35, 0xC80))     # drive list: values whose timer settings the INFO key opens, u32, 0xC80 ends them
SCP_SIGNS = (0x6108B1B8, 0x61087D08, 17, (11, 12, 13, 16))      # Super Control Panel: {n << 8 | 2, list, end}, 16 B a picture; the signs of 30, 32, 31, 35 also for 36, 39, 38, 37
LISTS = (0x6114C240, 0x6114C33C, 0x6115A7BC, 0x6115A8B8)      # 21 x {value, u16 3, u16 picture, strings}
# Shooting Menu 1 gets the rows High Res Shot and Live ND Shooting (Shooting Menu 2, where other bodies have them, is full): a pop-up Off / On,
# whose On leads with the right key to a page of its own. The pages are in the firmware; 5010 is listed nowhere, 685 (Keystone) only without a row.
ND_ON, ND_NUMBER, STR_TEXT = 875, 876, 1123 << 16 | 5      # label words {u16 kind, u16 string}: 5 = a text of our own
ROW, OLD, DONOR = 775, 5010, 685
MENU_REC, MENU_LIST, MENU_ROWS = 0x61137948, 0x611378C0, (10003, 111, 34, 1, 1038)
MENU_KIND = (0x611331FC, (0x3E, 4, 0x50, 0x61131E88, 4, 0x6112E8F4, 6, 0x6112E984, 6))     # {.., value pop-ups 12 B each, n, keys 24 B each, n, keys, n}
MENU_TEXTS = ((0x6115ED5C, 2619, 2438), (0x6115EFF0, 2562, 2439))
MENU_TEXTS_ND = ((0x6115ED50, 1254), (0x6115EFE4, 1255))
MENU_VALUES = ((0x6115FD9C, 0x6115FAE8, 6, "in the menu"), (0x6115FDA4, 0x6115EC98, 4, "in the pop-up"))   # {n, list}: names of a row's values {u16 sid, u16 n, names}
MENU_COLUMN = (0x611638EA, 19, 0x60E08F30, 0x60E08F4C)     # {u16 sid, u16 1}: how a row's value is looked up; address and count in the code
CANEXEC = (0x60AD1140, (685, 0x60AD00A6, 17), 0x60AD117C, (775, 0x60AD0118, 18))    # {sid, conditions (bytes), n} that grey a row
PREDICATES = (0x60ACF8AC, 172, (0x608222CC, 0x608223A6), 55, 0x6082281F)   # the conditions' functions; 55: the drive mode is 36
ND_LABEL, ND_HELP = b"Live ND Shooting (S/M)\0", b"S and M only: averages 2-8 shots\0"
NUMBER_LABEL, DELAY_LABEL = b"ND Number\0", b"Shutter Delay\0"
NUMBERS = ((2, b"ND2(1EV)\0", b"2 shots averaged, 20 MP\0"), (4, b"ND4(2EV)\0", b"4 shots averaged, 20 MP\0"), (0, b"ND8(3EV)\0", b"8 shots averaged, 20 MP\0"))   # the menu copies a text of our own into 33 characters, unchecked
# Page High Res Shot, screen (14, 85): Shutter Delay (759) and Charge Time (setting 760, ms between the frames for a flash: the take sequencer
# of the 8-frame burst waits it, stock code at 0x602B53E6). Page (14, 86), which nothing opens: Live ND Shooting with ND Number.
PAGES = (((0x611A4D7C, 0x611A2400, 0x611994C4), (0x611B1A14, 0x611AF038, 0x611A6084)), (0x611376A8, 0x61136BF4, 2), (0x61133744, 0x6112D10C, 2))
PAGES_ND = (((0x611A4D8C, 0x611A2448, 0x611A37AC), (0x611B1A24, 0x611AF080, 0x611B03E4)), (0x611376B4, 0x61136BF8, 4), (0x61133768, 0x6112D13C, 4))
# Settings 875 and 876 are the Add Effects of ART filters that feature_art_ux drops, moved to slots of that array which stock never reads,
# like the settings 877 .. 880 (feature_sharp_off, _border, _nf_look, _ir_swap). Slot 15 is the Log button's (port/config/reservations.json).
SETTINGS = ((ND_ON, 4 << 16 | 0xF5E1, 17 << 16 | 0xF5F1, 0x604CEED4 + 536 * 20, (0x80 << 16 | 875, 0x604CE088, 0, 4, 1), (0, 1)),
            (ND_NUMBER, 5 << 16 | 0xF5E1, 16 << 16 | 0xF5F1, 0x604CEED4 + 538 * 20, (0x80 << 16 | 876, 0x604CE08C, 0, 2, 1), (0, 4, 2)))
SID_KEYS = 0x604D8814                            # {u16 key, u16 slot} for each setting
STATE, STATE_OLD = 0x6117DF6C, (0x18A, 4, 168, 54, 40, 0)          # the state of a dropped Add Effect row becomes ND Number's picker
POPUP, POPUP_FLAGS = 0x79, 0x611BDAF4            # its number in the popup table (feature_art_ux copies the table and appends it), Charge Time's entry
# The start delay (setting 759, ms): the value 0, which every camera has that never set it, is 2 s, and 1 is none (layer.s, hr_tk).
DELAY_LISTS = (0x611BB278, 0x611BB2F0)           # the picker's values and help lines, 12 B each: 30000 .. 125, 0
DELAY_INDEX = 0x6113C69C                         # {sid, value, label number 23 ..}: 0, 125 .. 30000
RECORDS = {759: (0x604D2C78, (0, 125, 250, 500, 1000, 2000, 4000, 8000, 15000, 30000), (1, 125, 250, 500, 1000, 0, 4000, 8000, 15000, 30000))}     # the picker steps through them in this order; {sid, 0x80, list, 0, bytes, 2}: what a setting takes


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    alloc = helpers.get("reloc1")
    chosen = helpers.get("selected_modules", ())
    if alloc is None or not {"feature_pro_capture", "feature_small_target", "feature_menu_a2"} <= set(chosen):
        raise RuntimeError("feature_high_res: needs layout v2, feature_sec1_ext, feature_pro_capture (drive tables), feature_small_target and feature_menu_a2 (pictures)")
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow, reads, copies = [], [], [], []

    def stock(addr: int, n: int) -> bytes:
        reads.append((addr, addr + n))
        return bytes(main_dec[addr - base:addr - base + n])

    def u(fmt: str, addr: int) -> tuple:
        return struct.unpack("<" + fmt, stock(addr, struct.calcsize("<" + fmt)))

    def need(ok: bool, what: str) -> None:
        if not ok:
            raise RuntimeError(f"feature_high_res: {what}: not as studied")

    def put(addr: int, old: bytes, new: bytes, why: str) -> None:
        need(stock(addr, len(old)) == old and len(new) == len(old), f"{why} @{addr:#x} ({stock(addr, len(old)).hex()})")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": old.hex(), "new": new.hex(), "why": f"high_res: {why}"})
        allow.append((addr, addr + len(old)))

    def pack(addr: int, fmt: str, old: tuple, new: tuple, why: str) -> None:
        put(addr, struct.pack("<" + fmt, *old), struct.pack("<" + fmt, *new), why)

    def add(name: str, data: bytes, *copied: tuple) -> int:     # copied: {place in data, stock address, bytes}: other modules' changes there go along
        at = alloc.allocate(f"feature_high_res {name}", len(data), align=4)
        need(stock(at, len(data)) == b"\xff" * len(data), f"free space for {name}")
        edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * len(data), "new": data.hex(), "why": f"high_res: {name} ({len(data)} B)"})
        for off, src, n in copied:
            need(data[off:off + n] == stock(src, n), f"copy {name}")
            copies.append((src, n, at + off))
        return at

    # ---- code ----
    src = "".join(f"    .equ {k}, {v:#x}\n" for k, v in EQU.items()) + (HERE / "layer.s").read_text() + "\n" + (HERE / "merge.s").read_text()
    syms = dict(SYMS)
    for _, _, _, resume, _ in HOOKS:
        syms.update({f"E140_{k}": v for k, v in resume.items()})
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_high_res", size, align=4)
    blob, sy = asm(src, at, syms, audit=False)
    need(len(blob) == size and stock(at, size) == b"\xff" * size, "free space for the code")
    code = blob[:sy["q_tab"] - at]               # the tables and texts follow the code
    for name in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[name](code, at, "feature_high_res")
    edits.append({"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(), "why": f"high_res: hooks and merge ({size} B, Sec 1 ext)"})
    for site, old, label, _, why in HOOKS:
        n = len(old) // 2
        put(site, bytes.fromhex(old), b"\xdc" + struct.pack("<i", sy[label] - site) + b"\xcb" * (n - 5), why)
    need(stock(SID_SITE - 3, 3) == bytes.fromhex("2cf602") and stock(SID_SITE + 7, 4).hex() == SID_NEXT, "JudgeSeqAtt")
    put(SID_SITE, bytes.fromhex(SID_OLD), b"\xdd" + struct.pack("<i", sy["hr_sid"] - SID_SITE) + b"\x00\x04", "JudgeSeqAtt: High Res sequence in the High Res drive")
    for site, old, label, why in CALLS:
        put(site, bytes.fromhex(old), b"\xdd" + struct.pack("<i", sy[label] - site) + bytes.fromhex(old)[5:], why)
    for addr, old, label, why in WORDS:
        pack(addr, "I", (old,), (sy[label],), why)
    for addr, old, new, why in DATA:
        put(addr, bytes.fromhex(old), bytes.fromhex(new), why)
    # ---- drive modes ----
    vals = u(f"{N}I", VALUES)
    rows = dict(zip(vals, (stock(ROWS + 64 * k, 64) for k in range(N))))
    need(len(rows) == N and vals[-2:] == (35, HR) and struct.unpack("<16I", rows[HR]) == ROW_STOCK, "the MySet drive tables")
    like = struct.unpack("<16I", rows[ROW_LIKE])
    need(like[3:5] == (0, 2), "the row of Silent Sequential H")
    for v, mark in ((HR, 12), (HR_TIMER, 13)):
        rows[v] = struct.pack("<16I", *like[:4], mark, *like[5:])
    order = [w for v in vals[:-1] for w in {30: (30, HR), 35: (HR_TIMER, 35)}.get(v, (v,))]
    need(len({rows[v] for v in order}) == N + 1, "drive rows that differ")
    v_at, r_at = add("drive values", struct.pack(f"<{N + 1}I", *order)), add("drive rows", b"".join(rows[v] for v in order))
    helpers["drive_tables"] = (r_at, v_at, N + 1)
    pack(MYSET_DESC, "2H2I2H", (3568, 0x80, ROWS, VALUES, 64 * N, 64), (3568, 0x80, r_at, v_at, 64 * (N + 1), 64), "custom mode's drive descriptor: with our rows")
    conds = lambda name, cs: (add(name, b"".join(struct.pack("<2HI", s, v, 0) for s, v in cs)), len(cs))
    rec, sid, at, n = RULES_DRIVE
    maps: dict[int, int] = {}
    old = [u("4I", at + 16 * i) for i in range(n)]
    for _, _, m, cnt in old:
        need(cnt == NMAP, "the drive rules")
        if m not in maps:
            ent = dict(u("Hh", m + 4 * j) for j in range(NMAP))
            need(len(ent) == NMAP and set(ent) == set(vals) - {HR}, "a drive rule's map")
            maps[m] = add(f"drive rule map {m:#x}", stock(m, 4 * NMAP) + struct.pack("<HhHh", HR, ent[30], HR_TIMER, ent[35]), (0, m, 4 * NMAP))
            keys = list(ent)
    ours = add("drive rule map", b"".join(struct.pack("<Hh", v, HR_TIMER if v in TIMERS else HR) for v in (*keys, HR, HR_TIMER)))
    new = [(c, k, maps[m], NMAP + 2) for c, k, m, _ in old]
    new[RULE_AT:RULE_AT] = [(*conds(f"drive rule {i}", c), ours, NMAP + 2) for i, c in enumerate(ACTIVE)]
    pack(rec, "2H4I", (sid, 0xC80, at, n, 0, 0), (sid, 0xC80, add("drive rules", b"".join(struct.pack("<4I", *r) for r in new)), len(new), 0, 0), "rules of the drive modes: ours")
    rec, sid, at, n = RULES_QUALITY
    m, cnt = u("2I", at + 8)
    raw = add("quality rule map", b"".join(struct.pack("<Hh", u("H", m + 4 * j)[0], 0) for j in range(cnt)))
    need(cnt == 9 and u("H", m)[0] == 0, "the quality rules")
    new = b"".join(struct.pack("<4I", *conds(f"quality rule {i}", c), raw, cnt) for i, c in enumerate(OURS))
    pack(rec, "2H4I", (sid, 0xC80, at, n, 0, 0), (sid, 0xC80, add("quality rules", new + stock(at, 16 * n), (len(new), at, 16 * n)), n + len(OURS), 0, 0), "rules of the quality: RAW alone with our drive modes")
    put(0x60DE1326, bytes.fromhex("580ca000c80d"), bytes.fromhex("580ca000ca0d"), "High Res Shot's pop-up does not choose drive mode 36 itself: the drive mode of before stays stored")     # beq -> bra
    lst, n, refs, counts = DEPENDS
    ent = [u("2H2I", lst + 12 * i) for i in range(n)]
    need(not {ROW, ND_ON} & {e[0] for e in ent}, "what follows from a setting")
    new = []
    for sid, zero, at, cnt in ent:
        after = u(f"{cnt}H", at)
        if sid == 1487 or 3281 in after and 10 not in after[after.index(3281):]:
            at, cnt = add(f"follows from {sid}", struct.pack(f"<{cnt + 1}H", *after, 10)), cnt + 1
        new.append((sid, zero, at, cnt))
    both = add("follows from ours", struct.pack("<2H", 3281, 10))
    table = add("what follows from a setting", b"".join(struct.pack("<2H2I", *e) for e in (*new, (ROW, 0, both, 2), (ND_ON, 0, both, 2))))
    for a in refs:
        pack(a, "I", (lst,), (table,), "table of what follows from a setting: with ours")
    for a, old, now in counts:
        put(a, bytes.fromhex(old), bytes.fromhex(now), "count of what follows from a setting")
    for lst in LISTS:
        ent = {u("I", lst + 12 * j)[0]: lst + 12 * j for j in range(21)}
        for v, as_ in ((HR, 30), (HR_TIMER, 35)):
            put(ent[v] + 4, stock(ent[v] + 4, 8), stock(ent[as_] + 4, 8), f"drive list: {v} has the picture and name of {as_}")
    need(u("2I", NAMES[0][0] - 8 * 6) == (30, NAMES[1][3]) and u("2I", NAMES[0][0] - 8) == (35, NAMES[0][3]), "the drive modes' names")
    for a, v, old, new in NAMES:
        pack(a, "2I", (v, old), (v, new), f"drive list: name of {v}")
    put(0x60D9935D, bytes.fromhex("a01cc120"), bytes.fromhex("a01dc120"), "live view: the drive sign takes one picture more, that of 37")     # cmp 28 -> 29,d0; bgt
    a, lst, old = TIMER_KEY
    need(u("4I", lst) == old, "the drive modes with timer settings")
    pack(a, "I", (lst,), (add("drive modes with timer settings", struct.pack("<5I", *old[:3], HR_TIMER, old[3])),), "drive list: INFO opens the timer settings also for 37")
    a, lst, n, more = SCP_SIGNS
    signs = stock(lst, 16 * n) + b"".join(stock(lst + 16 * j, 16) for j in more)
    need(u("4I", lst + 16 * 11) == (0xFFFF, 7, 7, 5928), "the Super Control Panel's drive signs")
    at = add("Super Control Panel drive signs", signs, (0, lst, 16 * n))
    pack(a, "3I", (n << 8 | 2, lst, lst + 16 * n), (n + len(more) << 8 | 2, at, at + len(signs)), "Super Control Panel: drive signs of 36 to 39")
    # ---- Shooting Menu 1 ----
    pack(MENU_REC, "2HI", (0, len(MENU_ROWS), MENU_LIST), (0, len(MENU_ROWS) + 2, add("menu rows", struct.pack("<8H", *MENU_ROWS, ROW, ND_ON, 0))), "Shooting Menu 1: High Res Shot, Live ND Shooting")
    need(u("5H", MENU_LIST) == MENU_ROWS, "Shooting Menu 1's rows")
    a, k = MENU_KIND
    links = []
    for lst in (k[5], k[7]):
        need(u("6I", lst + 24 * 5) == (1, OLD, 0, 14, 78, 0), "Shooting Menu 1's keys")
        links.append(add("menu keys", stock(lst, 24 * 5) + struct.pack("<12I", 2, 1 << 16 | ROW, 0, 14, 85, 0, 2, 1 << 16 | ND_ON, 0, 14, 86, 0), (0, lst, 24 * 5)))
    pops = add("menu pop-ups", stock(k[3], 12 * k[4]) + struct.pack("<6I", 0, ROW, 0, 0, ND_ON, 0), (0, k[3], 12 * k[4]))
    pack(a, "9I", k, (*k[:3], pops, k[4] + 2, links[0], 7, links[1], 7), "Shooting Menu 1: Off / On pop-ups of the two rows, On opens their pages")
    for a, old, new in MENU_TEXTS:
        pack(a, "I2H", (OLD, 4, old), (ROW, 4, new), "Shooting Menu 1: High Res Shot's texts")
    strings = u("I", MENU_TEXTS_ND[0][0] + 8)[0]
    nd_label = add("text Live ND Shooting", ND_LABEL)
    for (a, old), text in zip(MENU_TEXTS_ND, (nd_label, add("help Live ND Shooting", ND_HELP))):
        pack(a, "I2HI", (DONOR, 4, old, strings), (ND_ON, 5, 1123, text), "Shooting Menu 1: Live ND Shooting's texts")
    for a, lst, n, where in MENU_VALUES:         # Off / On, as the donor's
        names = next(stock(lst + 8 * j, 8)[2:] for j in range(n) if u("H", lst + 8 * j)[0] == DONOR)
        need(names[:2] == b"\2\0", "the names Off, On")
        pack(a, "2I", (n, lst), (n + 2, add(f"values {where}", stock(lst, 8 * n) + b"".join(struct.pack("<H", s) + names for s in (ROW, ND_ON)), (0, lst, 8 * n))), f"Shooting Menu 1: Off / On {where}")
    lst, n, ref, cnt = MENU_COLUMN
    need(stock(ref, 2) == b"\xfc\xd1" and stock(cnt, 3) == bytes((0xAA, n, 0xD4)) and u("H", lst + 4 * n)[0] != 1, "how a row's value is looked up")
    pack(ref + 2, "I", (lst,), (add("menu value kinds", stock(lst, 4 * n) + struct.pack("<4H", ROW, 1, ND_ON, 1), (0, lst, 4 * n)),), "menu: how a row's value is looked up, with the two rows")
    put(cnt + 1, bytes([n]), bytes([n + 2]), "menu: count of the rows whose value is looked up")
    a, old, b, like = CANEXEC
    need(u("3I", b) == like, "what greys High Res Shot")
    lst, n, refs, k, was = PREDICATES
    need(u("I", lst + 4 * k)[0] == was, "condition 55")
    pack(a, "3I", old, (ND_ON, add("grey conditions", stock(like[1], like[2]) + bytes([n]), (0, like[1], like[2])), like[2] + 1), "Live ND Shooting is grey when High Res Shot is, and outside S and M")
    table = add("grey functions", stock(lst, 4 * k) + struct.pack("<I", sy["hr_gd"]) + stock(lst + 4 * k + 4, 4 * (n - k - 1)) + struct.pack("<I", sy["hr_gr"]),
                (0, lst, 4 * k), (4 * k + 4, lst + 4 * k + 4, 4 * (n - k - 1)))
    for a in refs:
        need(stock(a - 2, 2) == b"\xfc\xdc", "the table of grey functions")
        pack(a, "I", (lst,), (table,), "table of the functions that grey a row: with S or M")
    # ---- the two pages, and the start delay ----
    need(all(len(t) <= 33 for _, *ts in NUMBERS for t in ts) and max(map(len, (ND_LABEL, ND_HELP, NUMBER_LABEL, DELAY_LABEL))) <= 33, "texts short enough for the menu's buffer")
    vlist = lambda rows: struct.pack(f"<{3 * len(rows)}I", *(x for r in rows for x in r))
    names_at = add("ND numbers", vlist([(v, STR_TEXT, add(f"text {v}", t)) for v, t, _ in NUMBERS]))
    helps_at = add("ND number helps", vlist([(v, STR_TEXT, add(f"help {v}", t)) for v, _, t in NUMBERS]))
    label, delay = add("text ND Number", NUMBER_LABEL), add("text Shutter Delay", DELAY_LABEL)
    title = add("title Live ND Shooting", struct.pack("<2I", STR_TEXT, nd_label))
    need("feature_art_ux" in helpers["selected_modules"], "feature_art_ux, whose popup table takes the picker,")
    for i, (a, old_rows, strings) in enumerate(PAGES[0]):
        need([u("I", old_rows + 36 * j)[0] for j in range(2)] == [ROW, 760], "page High Res Shot's rows")
        row = struct.pack("<9I", 759, STR_TEXT, delay, DELAY_LISTS[0], 10, 0, strings, 0, 0)
        pack(a, "2I", (old_rows, 2), (add(f"page rows {i}", row + stock(old_rows + 36, 36), (36, old_rows + 36, 36)), 2), "page High Res Shot: Shutter Delay, Charge Time")
    for i, (a, old_rows, old_title) in enumerate(PAGES_ND[0]):
        need(u("I", old_rows)[0] == 782, "page (14, 86)'s rows")
        row = struct.pack("<9I", ND_NUMBER, STR_TEXT, label, names_at, len(NUMBERS), 0, PAGES[0][i][2], 0, 0)
        pack(a + 4, "5I", (0x41, old_rows, 4, 0, old_title), (0x41, add(f"ND page rows {i}", row), 1, 0, title), "page Live ND Shooting: ND Number")
    a, old, n = PAGES[1]
    need(u("2H", old) == (ROW, 760), "the page's order")
    pack(a, "2I", (old, n), (add("page order", struct.pack("<2H", 759, 760)), 2), "page High Res Shot: order of the rows")
    a, old, n = PAGES_ND[1]
    pack(a, "2I", (old, n), (add("ND page order", struct.pack("<2H", ND_NUMBER, 0)), 1), "page Live ND Shooting: order of the rows")
    a, old, n = PAGES[2]
    need(u("12I", old) == (2, 1 << 16 | ROW, 0, 8, 311, 0, 1, 760, 0, 8, 312, 0), "the page's keys")
    pack(a, "2I", (old, n), (add("page keys", struct.pack("<6I", 1, 759, 0, 8, 311, 0) + stock(old + 24, 24), (24, old + 24, 24)), 2), "page High Res Shot: what the right key opens")
    a, old, n = PAGES_ND[2]
    pack(a, "2I", (old, n), (add("ND page keys", struct.pack("<6I", 1, ND_NUMBER, 0, 8, STATE_OLD[0], 0)), 1), "page Live ND Shooting: what the right key opens")
    put(0x60E8195D, bytes.fromhex("facbf802c852"), bytes.fromhex("facbf802ca52"), "page High Res Shot: a row's value is shown the way Charge Time's is")     # beq -> bra after `cmp 760,d3`
    pack(STATE, "6I", STATE_OLD, (STATE_OLD[0], 5, ND_NUMBER, 25, POPUP, 0), "ND Number's picker: state")
    helpers.setdefault("popup_extra", []).append(struct.pack("<6I", POPUP, add("title ND Number", struct.pack("<2I", STR_TEXT, label)), len(NUMBERS),
        names_at, helps_at, u("6I", POPUP_FLAGS)[5]))
    for sid, key, new_key, rec, was, allowed in SETTINGS:
        pack(SID_KEYS + 4 * sid, "I", (key,), (new_key,), f"setting {sid}: a slot of its array that stock never reads")
        pack(rec, "3I2H", was, (was[0], add(f"values {sid}", bytes(allowed)), 0, len(allowed), 1), f"setting {sid}: values allowed")
    for lst in DELAY_LISTS:
        need([u("I", lst + 12 * j)[0] for j in range(10)] == list(RECORDS[759][1])[::-1], "the start delay's lists")
        pack(lst + 48, "I", (2000,), (0,), "start delay: 2 s is the value 0, the default")
        pack(lst + 108, "I", (0,), (1,), "start delay: none is the value 1")
    need([u("3I", DELAY_INDEX + 12 * j) for j in range(10)] == [(759, v, 23 + j) for j, v in enumerate(RECORDS[759][1])], "the start delay's labels")
    pack(DELAY_INDEX + 4, "I", (0,), (1,), "start delay: none is the value 1")
    pack(DELAY_INDEX + 64, "I", (2000,), (0,), "start delay: 2 s is the value 0")
    for sid, (rec, was, now) in RECORDS.items():
        r = u("2H2I2H", rec)
        need(r[:2] == (sid, 0x80) and r[3:] == (0, 2 * len(was), 2) and u(f"{len(was)}H", r[2]) == was, f"values of setting {sid}")
        pack(rec, "2H2I2H", r, (sid, 0x80, add(f"values {sid}", struct.pack(f"<{len(now)}H", *now)), 0, 2 * len(now), 2), f"setting {sid}: values allowed")
    names = [n for n in sy if n.startswith("hr_")] + ["hook", "mch", "hot", "msr", "gan", "wch", "mrg", "orf", "hsp", "flk", "bsy", "ndh", "ncb", "pos_zero", "q_tab"]
    symbols = {k: hex(sy[k]) for k in names}
    return {"name": "feature_high_res", "edits": edits, "allowlisted_sites": allow, "symbols": symbols, "reads": reads, "copies": copies,
            "metadata": {"high_res": {"symbols": symbols, "block": hex(HR_B)}}}

