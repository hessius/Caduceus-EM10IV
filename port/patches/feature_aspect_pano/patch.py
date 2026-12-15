"""#38 Tier 0: XPan 65:24 ("Panorama") and 21:9 ("Wide") still aspects (opt-in build flag --xpan).

E140 port of the E-P7 aspect work (refs/caduceus-ep7/docs/ASPECT.md, patches/aspect + aspect_fix), re-derived
on E140 (every site disassembled / byte-checked here; see port/docs/xpan_aspect.md). The hidden stock aspect
ids 6 (7:6) and 7 (6:5) are repurposed as Panorama 65:24 and Wide 21:9:

* selectable: validator sid 270 list -> [1,3,2,4,9,6,7] (7 new bytes at the end of the Sec 1 tail, loaded
  first, so before the Sec 2 record that points at it), main-menu option list (8 entries, text
  "Panorama"/"Wide", strings 241/2661), Live Control / SCP option strip record (7 entries, icons);
* SCP pop-up strip (Lv_Control row 16): 7-entry lists in Sec 6 ext: the five stock icon entries plus two
  kind-3 icon entries for XPan / 21:9: new RIDs 0x7e00..0x7e03 resolved by a stub on osd_bitmap_get to filled-box
  PackBits records in Sec 6 ext (docs/xpan_labels.md; tiles.txt + encoder below); pixel-size title readout 0x60e9f01d gets a 7-column table
  in Sec 6 ext (without it ids 6/7 miss and the caller prints stale stack);
* capture: the 43 per-aspect size tables + split capture W/H rows + rec-view rows (upstream values,
  `tables.json`), the ORF AspectFrame dispatch (ids 6/7 -> width-limited case), the UI 640-class size
  switches S1-S4 / playback frame S10 (dead 5:4/7:6/6:5 case blocks rewritten in place, 640 x 240 / 272),
  the UI ratio switch S5 (65:24 / 21:9) and fit group S6;
* live view / AF / AE: **16:9** for ids 6/7 (ratio pair u8 + u16, 320x240 bounds, CapThr LV output switches
  S7-S9, AF grid rows/cols switches, AF window rows, AF selector / AF frame / metering / selected-point
  lookups). The XPan live-view frame of upstream needs pair-keyed AF/AE driver hooks in Sec 4, and every
  Sec <= 5 tail and gate pool is full, so this build frames with the 16:9 view (picture = centre band).

Nothing here is reached unless the aspect setting holds 6 or 7, which only this module's validator list
allows; the stock ids keep their stock results everywhere (checked in verify_xpan_emu.mjs).
"""
from __future__ import annotations

import json
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCP_AT = 0x61229600           # 2,048 B window 0x61229600..0x61229e00 (the unused rest of feature_min_ss's block)
SCP_LIMIT = 0x61229E00
CODE_AT = 0x6122B600          # reserved window 0x6122b600..0x6122bc00 (Sec 6 extension)
DATA_AT = 0x6122B700
LIMIT = 0x6122BC00

# ---- selectability ---------------------------------------------------------------------------------
VREC = 0x604D1134             # validator record sid 270 {u16 270, u16 0x80, list, alt, u8 count 5, 1, 0, 1}
VLIST_STOCK = 0x604CDE84      # [1,3,2,4,9]
VLIST_NEW = 0x602107F8        # 7 new bytes at the end of the Sec 1 tail (0x60210078..0x60210800, loads first)
VALUES_NEW = bytes([1, 3, 2, 4, 9, 6, 7])
MENU_DESC = 0x6115FAF0        # {u16 270, u16 6, u32 0x6115f410}
MENU_LIST = 0x6115F410        # 6 x {u32 value, u16 type, u16 string, u32 cond}: 1,3,2,4,9,10
MENU_COND = 0x6115E618
SCP_REC = 0x6115BBFC          # {u16 270, u16 5, A, B}
SCP_A, SCP_B, SCP_COND = 0x6115A9B4, 0x6115A9F0, 0x61159150
ROW16 = 0x61150084            # Lv_Control row 16 {u32 16, A 0x6114c180, B 0x6114c1bc, u32 5}
ROW16_A, ROW16_B = 0x6114C180, 0x6114C1BC
ROW16_COND = 0x61148F04
KIND_TEXT = 5                 # option entry {value, u16 5, u16 0, ASCII ptr}: label_by_value draws it inline
ROW16_TEXT = ((6, b"XPan"), (7, b"21:9"))   # strings stay in the data (layout unchanged), now unused
ROW16_NEW_RID = {"A": {6: 0x7E00, 7: 0x7E01}, "B": {6: 0x7E02, 7: 0x7E03}}   # kind-3 entries (docs/xpan_labels.md)

# ---- filled-box label records (docs/xpan_labels.md section 4) ---------------------------------------------
BITMAP_GET_SITE = 0x60D0C509  # in osd_bitmap_get 0x60d0c4ff: mov (0x61fc0e58),a0
BITMAP_GET_STOCK = bytes.fromhex("fca0580efc61")
BITMAP_GET_RESUME = 0x60D0C50F
STUB_AT = 0x6122B9F4          # 29 B resolver stub, right after the option-list data
PTRS_AT = STUB_AT + 32        # four u32 -> headers (A6, A7, B6, B7)
HDRS_AT = PTRS_AT + 16        # four 24-B records
TABLES_AT = 0x61227C00        # four u16 row-offset tables (344 B)
RID0 = 0x7E00
# pool windows for the unique row bodies, first fit in this order
POOL_WINDOWS = ((TABLES_AT + 344, 0x61228000), (HDRS_AT + 96, 0x6122BC00), (0x6122BCB0, 0x6122C000))
# ranges (beyond CODE_AT..LIMIT) this module writes in the Sec 6 extension; module_layout/fw.py reserve them
EXT_WINDOWS = ((0x6122B600, 0x6122BC00), (TABLES_AT, 0x61228000), (0x6122BCB0, 0x6122C000), (SCP_AT, SCP_LIMIT))
# ---- SCP aspect tile + live-view info icon (docs/xpan_scp_tile.md) -------------------------------------------
SCP_RIDS = (0x7E04, 0x7E05)   # SCP tile records, 106x31; the info icon reuses the strip records 0x7e00 / 0x7e01
SCP_W, SCP_H, SCP_BX, SCP_BY, SCP_BW, SCP_BH, SCP_TY = 106, 31, 20, 2, 66, 27, 3
SCP_PIX = {".": 0x16, "+": 0x17, "=": 0x18, "#": 0}
SCP_STATES = ((1, 2), (3, 6), (2, 3), (4, 5), (9, 4), (6, 7), (7, 8))
LV_STATES = ((1, 2), (2, 4), (9, 6), (4, 5), (3, 3), (6, 7), (7, 9))
SCP_IMAGES_STOCK, SCP_WIDGET = 0x61087EF4, 0x6108B2C0
LV_IMAGES_STOCK, LV_WIDGET = 0x610744B0, 0x610779C4
SCP_STATE_STOCK = ((0x60DF93F8, 0x61152FC8, 0x60DF93FC), (0x60DFF75A, 0x61156018, 0x60DFF75E))
LV_TABLE_SITES = ((0x60E24EEE, 0x6116EFBC, 0x60E24EF4, 5, 7), (0x60E24F1F, 0x6116EFC4, 0x60E24F25, 4, 6))
LV_SELECT_SITE = 0x60D994F4
LV_SELECT_STOCK = bytes.fromhex("a002c822a004c810a006c810a005c810a003c810ca108a01ca0c8a02ca088a04ca048a03")
LV_SELECT_NEW = bytes.fromhex("82f8ec01c8042a052afef8c601ca17") + b"\xcb" * 21
SCP_DATA_SHA256 = "34f07438edaf814ac2b7a6f4dc5f64f98d896e905e8234ac68f0cfaa99fd845d"
# box geometry: record WxH, box x, y, w, h, text band start row inside the box
GEO = {"A": (50, 38, 4, 6, 42, 26, 5), "B": (64, 48, 5, 8, 54, 33, 7)}
A_BOX, B_GRAD = 0x16, ((3, 0x70), (5, 0x6F), (8, 0x6E), (12, 0x6D), (16, 0x66), (22, 0x5C), (27, 0x5D), (29, 0x65), (33, 0x67))
DIGIT = 0x10
# tile characters -> palette index; '.' = box colour. '=' / '+' are anti-aliased edge pixels (A: 0x18 dark / 0x17 mid,
# B: 0x5a mid only; B has no dark edge colour, so '=' is the digit colour there).
TILE_PIX = {"A": {"#": DIGIT, "=": 0x18, "+": 0x17}, "B": {"#": DIGIT, "=": DIGIT, "+": 0x5A}}


def load_tiles() -> dict[str, list[str]]:
    bands: dict[str, list[str]] = {}
    cur = None
    for line in (HERE / "tiles.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("# "):
            continue
        if line.startswith("[") and line.endswith("]"):
            cur = line[1:-1]
            bands[cur] = []
        elif cur is not None:
            bands[cur].append(line)
    return bands


def packbits_row(px: list[int]) -> bytes:
    """One PackBits row body: trailing zeros dropped, run = 0x80|n,value (n 1..127), literal = n,bytes; then
    the mandatory 0x00 terminator (the blitter 0x60d05c6d stops a row only on 0 or past the clip edge)."""
    px = list(px)
    while px and px[-1] == 0:
        px.pop()
    out, lit, i = b"", b"", 0

    def flush():
        nonlocal out, lit
        if lit:
            out += bytes([len(lit)]) + lit
            lit = b""
    while i < len(px):
        j = i
        while j < len(px) and px[j] == px[i] and j - i < 127:
            j += 1
        n = j - i
        if n >= 3 or (n == 2 and not lit):
            flush()
            out += bytes([0x80 | n, px[i]])
        else:
            lit += bytes(px[i:j])
            assert len(lit) < 128
        i = j
    flush()
    out += b"\x00"
    assert out[-1] == 0
    return out


def icon_rows(key: str, band: list[str]) -> list[bytes]:
    W, H, bx, by, bw, bh, ty = GEO[key[0]]
    assert len(band) and all(len(r) == bw for r in band), f"[{key}] band must be {bw} wide"
    assert ty + len(band) <= bh, f"[{key}] text band leaves the box"
    out = []
    for y in range(H):
        r = y - by
        if not 0 <= r < bh:
            out.append(packbits_row([]))
            continue
        c = A_BOX if key[0] == "A" else next(v for lim, v in B_GRAD if r < lim)
        px = [0] * bx + [c] * bw + [0] * (W - bx - bw)
        if r in (0, bh - 1):
            px[bx] = px[bx + bw - 1] = 0                       # box corners
        if 0 <= r - ty < len(band):
            for x, ch in enumerate(band[r - ty]):
                assert ch == "." or ch in TILE_PIX[key[0]], f"[{key}] bad tile char {ch!r}"
                if ch != ".":
                    px[bx + x] = TILE_PIX[key[0]][ch]
        assert len(px) == W
        out.append(packbits_row(px))
    return out


def label_icons() -> dict[int, bytes]:
    """{address: bytes} of everything the filled-box records need (stub excluded), all asserted."""
    bands = load_tiles()
    keys = ("A6", "A7", "B6", "B7")
    assert list(bands) == list(keys) + ["S6", "S7"], f"tiles.txt bands {list(bands)}"
    rows = {k: icon_rows(k, bands[k]) for k in keys}
    wins = [list(w) for w in POOL_WINDOWS]
    mem: dict[int, int] = {}

    def put(a: int, b: bytes):
        for i, c in enumerate(b):
            assert a + i not in mem, f"label data overlap at {a + i:#x}"
            mem[a + i] = c
    place = {}
    for b in sorted({b for r in rows.values() for b in r}, key=lambda b: (-len(b), b)):
        for w in wins:
            if w[0] + len(b) <= w[1]:
                place[b] = w[0]
                put(w[0], b)
                w[0] += len(b)
                break
        else:
            raise RuntimeError("feature_aspect_pano: label row pool is full")
    t, hdrs, ptrs = TABLES_AT, b"", b""
    for i, k in enumerate(keys):
        offs = [place[b] - t for b in rows[k]]
        assert all(0 <= o < 0x10000 for o in offs)
        put(t, b"".join(struct.pack("<H", o) for o in offs))
        ptrs += struct.pack("<I", HDRS_AT + 24 * i)
        W, H = GEO[k[0]][:2]
        hdrs += struct.pack("<HHHHHHIII", 10, W, H, 8, 1, 0, 2 * len(rows[k]) + sum(map(len, set(rows[k]))), t, 0)
        t += 2 * len(rows[k])
    assert t == TABLES_AT + 344
    # every row body ends with 0x00 and decodes to <= W pixels
    for k in keys:
        for b in rows[k]:
            assert b[-1] == 0
            n, i = 0, 0
            while b[i]:
                if b[i] & 0x80:
                    n += b[i] & 0x7F
                    i += 2
                else:
                    n += b[i]
                    i += 1 + b[i]
            assert n <= GEO[k[0]][0]
    put(PTRS_AT, ptrs)
    put(HDRS_AT, hdrs)
    return mem


SCP_STYLE_OFF = 0x6C4          # 1,732 B into the block: 16 zero bytes (style array shared by both widgets)


def scp_tile_data(at) -> bytes:
    """The 1,916 B window block of docs/xpan_scp_tile.md section 3.2 (layout fixed, SHA-256 asserted)."""
    bands = load_tiles()
    assert "S6" in bands and "S7" in bands
    recs = []
    for k in ("S6", "S7"):
        band = bands[k]
        assert len(band) == 21 and all(len(r) == SCP_BW for r in band), f"[{k}] band must be {SCP_BW}x21"
        rows = []
        for y in range(SCP_H):
            r = y - SCP_BY
            px = [0] * SCP_W
            if 0 <= r < SCP_BH:
                px[SCP_BX:SCP_BX + SCP_BW] = [0x16] * SCP_BW
                if r in (0, SCP_BH - 1):
                    px[SCP_BX] = px[SCP_BX + SCP_BW - 1] = 0x18
                if 0 <= r - SCP_TY < len(band):
                    for x, ch in enumerate(band[r - SCP_TY]):
                        px[SCP_BX + x] = SCP_PIX[ch]
            rows.append(packbits_row(px))
        recs.append(rows)
    ptrs_at = SCP_AT
    hd = ptrs_at + 24
    vt = hd + 48
    il = vt + 56
    of = il + 112
    ptrs = struct.pack("<6I", *(HDRS_AT + 24 * i for i in range(4)), hd, hd + 24)
    vtab = b"".join(struct.pack("<II", *p) for p in SCP_STATES)
    stock_il = at(SCP_IMAGES_STOCK, 80)
    assert all(stock_il[16 * i:16 * i + 12] == stock_il[:12] for i in range(5))
    ent = lambda rid: stock_il[:12] + struct.pack("<I", rid)
    ilist = stock_il + ent(SCP_RIDS[0]) + ent(SCP_RIDS[1])
    n = sum(2 * len(r) for r in recs)
    bo = of + n
    body, blob = {}, b""
    for b in sorted({x for r in recs for x in r}, key=lambda x: (-len(x), x)):
        body[b] = bo + len(blob)
        blob += b
    hdr, offs, t = b"", b"", of
    for rows in recs:
        hdr += struct.pack("<6H3I", 10, SCP_W, len(rows), 8, 1, 0, 2 * len(rows) + sum(map(len, set(rows))), t, 0)
        offs += b"".join(struct.pack("<H", body[x] - t) for x in rows)
        t += 2 * len(rows)
    data = ptrs + hdr + vtab + ilist + offs + blob
    data += b"\0" * (-len(data) % 4)
    assert SCP_AT + len(data) == SCP_AT + SCP_STYLE_OFF, (len(data), hex(SCP_STYLE_OFF))
    data += b"\0" * 16
    data += b"".join(struct.pack("<II", *p) for p in LV_STATES)
    data += at(LV_IMAGES_STOCK, 80) + ent(0x7E00) + ent(0x7E01)
    assert SCP_AT + len(data) <= SCP_LIMIT and len(data) == 1916, len(data)
    import hashlib
    assert hashlib.sha256(data).hexdigest() == SCP_DATA_SHA256, "SCP tile data block differs from the spec"
    return data


def resolver_stub() -> bytes:
    stub = (bytes.fromhex("fca0580efc61" "fac9007e" "c40e" "fac9057e" "c508") + b"\xfc\xdc"
            + struct.pack("<I", (SCP_AT - RID0 * 4) & 0xFFFFFFFF) + b"\xdc"
            + struct.pack("<i", BITMAP_GET_RESUME - (STUB_AT + 24)))
    assert len(stub) == 29
    assert stub.hex() == "fca0580efc61fac9007ec40efac9057ec508fcdc009e2061dc030baeff"
    return stub

# ---- pixel-size title readout 0x60e9f01d (d0 aspect, d1 size key, a0 &w, a1 &h) --------------------------
RD_IDS = 0x611D11E4           # u16[5] = 1,3,2,4,9
RD_ROWS = 0x611D11EE          # 10 x {u16 key, u16 w[5], u16 h[5]}
# size key -> id-6 row of the u32 {id, w, h} capture table (tables.json) whose stock-id rows equal that key's
RD_SRC = {0: 0x60B7DCEC, 13: 0x60B7DB84, 11: 0x60B7DA94, 8: 0x60B7D92C, 7: 0x60B7D8B4, 6: 0x60B7E0D4,
          5: 0x60B7E05C, 3: 0x60B7DDDC, 20: 0x60B7DECC, 21: 0x60B7DF44}
# literal sites (the 4-byte literal, instruction + 2): (addr, stock target, offset into ids'/rows')
RD_LITS = [(0x60E9F02C, RD_ROWS + 2, "rows", 2), (0x60E9F034, RD_ROWS + 12, "rows", 16),
           (0x60E9F069, RD_ROWS, "rows", 0), (0x60E9F07C, RD_IDS, "ids", 0), (0x60E9F0B1, RD_ROWS, "rows", 0)]
RD_IMMS = [(0x60E9F09E, "a505", "a507", "cmp 5,d1 -> 7 (id count)"),
           (0x60E9F0A4, "2016", "201e", "add 22,a0 -> 30 (row size)"),
           (0x60E9F0AA, "f90216", "f9021e", "mul 22,d2 -> 30 (row size)"),
           (0x60E9F08F, "200c", "2010", "add 12,a0 -> 16 (h column)"),
           (0x60E9F0C3, "220c", "2210", "add 12,a2 -> 16 (h column, log)")]
STR_PANORAMA, STR_WIDE = 241, 2661   # English bank: "Panorama", "Wide" (same ids as E-P7)

# ---- capture-side dispatch -------------------------------------------------------------------------
ORF_JT = 0x6053B664           # ORF AspectFrame, index id-1: 0x603f8d11 width-limited, 0x603f8d3a height-limited
ORF_W, ORF_H = 0x603F8D11, 0x603F8D3A
S6_JT = 0x60AF2C54            # fit group, index id: 0x60872fdc width scale, 0x60872fe7 height scale (2,3,10)
S6_W, S6_H = 0x60872FDC, 0x60872FE7
S5_ID6 = (0x6085B970, "80074218" "8006ca24", "80414218" "8018ca24")   # mov 7/6 -> 65/24
S5_ID7 = (0x6085B978, "8006ca04", "8015ca14")                         # mov 6; bra 97e -> mov 21; bra 98e (16:9's H 9)
# 640-class switches: (name, JT base (index id), id-5 block P, W-reg prefix, H-reg prefix, join, default)
SWITCHES = [
    ("S1", 0x60AF5A04, 0x608843D7, 0x2E, 0x2F, 0x608843F9, 0x608843F3),
    ("S2", 0x60AF5A30, 0x608844AA, 0x2F, 0x2E, 0x608844CC, 0x608844C6),
    ("S3", 0x60AFF0D4, 0x60892B66, 0x2D, 0x2C, 0x60892B88, 0x60892B82),
    ("S4", 0x60AFF6C8, 0x6089499C, 0x2C, 0x2D, 0x608949BE, 0x608949B8),
    ("S10", 0x60B10940, 0x608D3D75, 0x24, 0x2F, 0x608D3D97, 0x608D3D91),
]
XPAN_H, WIDE_H, W640 = 240, 272, 640

# ---- live view / AF / AE: 16:9 for ids 6/7 ------------------------------------------------------------
PAIR_U8 = 0x60245F70          # .data (RAM copy) u8 (W,H) by id; id 3 = 16:9 at 0x60245f6a
PAIR_U16 = 0x604E2006         # u16 (W,H) by id-1
GRID320 = 0x604DB692          # u16 (x0,x1,y0,y1) by id; id 3 row 0x604db67a
# CapThr output-size switches (index base 0 = id; entry 0 = default). name, dead block, jump table, scratch reg for
# the height (the register the stock 1:1 case uses), stack offsets of width/height, join address.
LV_BOXES = [("S7", 0x6087BD4E, 0x60AF356C, "d1", 44, 48, 0x6087BD80),
            ("S8", 0x6087C054, 0x60AF3598, "a1", 40, 44, 0x6087C086),
            ("S9", 0x6087C54A, 0x60AF35C4, "d1", 48, 52, 0x6087C57C)]
LV_STOCK_BLOCK = bytes.fromhex("2c8002ca142c3002ca232c4002ca1e2ca002ca19")
LV_NEW_BLOCK = {"S7": "2df000ca052d10012c8002422c4630ca23cbcbcb",
                "S8": "25f000ca052510012c80024228472cca23cbcbcb",
                "S9": "2df000ca052d10012c800242304634ca23cbcbcb"}
AFWIN = (0x60716F5C, 0x60716F88)   # u16 (w,h) by id; ids 6/7 stock (0,0)
AFDIM = [  # compare chains on the aspect id (movbu (a2),d0); default case = log + the 1/2 (resp. 1/4) result
    # (start, {target: ids}, fallthrough)
    (0x6066333C, [(0x6066335C, (3, 6, 7)), (0x60663363, (4,)), (0x6066336A, (9, 10))], 0x60663356),
    (0x606633AE, [(0x606633D7, (3, 6, 7, 10)), (0x606633C8, (2,)), (0x606633D1, (9,))], 0x606633CD),
]
AFDIM_STOCK = ["a001c818a002c814a003c816a004c819a009c81ca00ac818ca1d",
               "a001c81da002c814a003c81fa004c811a009c811a00ac813ca17"]
HOOKS = [  # name, site, stock bytes, resume
    ("af_sel", 0x60DCF86D, "2c0e01f0f2", 0x60DCF872),
    ("ag1", 0x60DF0298, "0cfa23e400", 0x60DF029D),
    ("ag2", 0x60DF0463, "0cfa23e400", 0x60DF0468),
    ("mt", 0x60E276E9, "9500085834", 0x60E276EE),
    ("sv", 0x60E3075F, "5d0804f80904", 0x60E30765),
    ("df", 0x60BAACEF, "f89614f89215", 0x60BAACF5),   # AF frame drawing: ids 6/7 -> 16:9 enlargement (docs/xpan_af.md)
]
HOOK_CONTEXT = {  # bytes right after each resume (the loop body the stub feeds), checked stock
    "af_sel": "5808a064c84e",
    "ag1": "db1ef9160c99f16975f191",
    "ag2": "db1ef9160c99f16975f191",
    "mt": "db9cf16874a4c91b",
    "sv": "db70a2c909f800",
    "df": "f8bd349319f1d6",
}


def _ent(value: int, typ: int, string: int, cond: int) -> bytes:
    return struct.pack("<IHHI", value, typ, string, cond)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    assemble_asm = helpers["assemble_asm"]

    def at(a: int, n: int) -> bytes:
        return bytes(main_dec[a - base:a - base + n])

    def u32(a: int) -> int:
        return struct.unpack("<I", at(a, 4))[0]

    edits: list[dict] = []
    allow: list[tuple[int, int]] = []

    def edit(addr: int, new: bytes, why: str, expect: bytes | None = None):
        exp = at(addr, len(new)) if expect is None else expect
        if at(addr, len(exp)) != exp:
            raise RuntimeError(f"feature_aspect_pano: {why}: stock bytes at {addr:#x} differ")
        if exp == new:
            raise RuntimeError(f"feature_aspect_pano: {why}: no-op edit at {addr:#x}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": exp.hex(), "new": new.hex(),
                      "why": f"feature_aspect_pano: {why}"})
        if not (0x6121C000 <= addr < 0x6122C000 or addr == VLIST_NEW):     # tail / ext: audit ranges
            allow.append((addr, addr + len(new)))

    # -- validator --------------------------------------------------------------------------------------
    sid, attr, lst, alt, cnt = struct.unpack("<HHIIB", at(VREC, 13))
    if (sid, attr, lst, alt, cnt) != (270, 0x80, VLIST_STOCK, 0, 5) or list(at(VLIST_STOCK, 5)) != [1, 3, 2, 4, 9]:
        raise RuntimeError("feature_aspect_pano: validator record sid 270 not stock")
    edit(VLIST_NEW, VALUES_NEW, f"aspect value list [1,3,2,4,9,6,7] in the Sec 1 tail @{VLIST_NEW:#x}",
         expect=b"\xff" * len(VALUES_NEW))
    edit(VREC + 4, struct.pack("<I", VLIST_NEW), f"validator sid 270 list -> [1,3,2,4,9,6,7] @{VLIST_NEW:#x}")
    edit(VREC + 12, b"\x07", "validator sid 270 count 5 -> 7")

    # -- option lists (Sec 6 extension data) ------------------------------------------------------------
    def stock_list(addr: int, n: int, typ: int, cond: int) -> list[bytes]:
        rows = [at(addr + 12 * i, 12) for i in range(n)]
        for r in rows:
            v, t, _s, c = struct.unpack("<IHHI", r)
            if t != typ or c != cond:
                raise RuntimeError(f"feature_aspect_pano: option list {addr:#x} row {r.hex()} not stock")
        return rows

    if at(MENU_DESC, 8) != struct.pack("<HHI", 270, 6, MENU_LIST):
        raise RuntimeError("feature_aspect_pano: main-menu descriptor {270, 6, list} not stock")
    menu = stock_list(MENU_LIST, 6, 4, MENU_COND)
    if [struct.unpack_from("<I", r)[0] for r in menu] != [1, 3, 2, 4, 9, 10]:
        raise RuntimeError("feature_aspect_pano: main-menu aspect list values not stock")
    menu_new = menu[:5] + [_ent(6, 4, STR_PANORAMA, MENU_COND), _ent(7, 4, STR_WIDE, MENU_COND)] + menu[5:]
    if at(SCP_REC, 12) != struct.pack("<HHII", 270, 5, SCP_A, SCP_B):
        raise RuntimeError("feature_aspect_pano: SCP/Live Control record {270, 5, A, B} not stock")
    if at(ROW16, 16) != struct.pack("<IIII", 16, ROW16_A, ROW16_B, 5):
        raise RuntimeError("feature_aspect_pano: Lv_Control row 16 record not stock")
    scp = {}
    for name, addr in (("A", SCP_A), ("B", SCP_B)):
        rows = stock_list(addr, 5, 3, SCP_COND)
        if [struct.unpack_from("<I", r)[0] for r in rows] != [1, 3, 2, 4, 9]:
            raise RuntimeError(f"feature_aspect_pano: SCP list {name} values not stock")
        scp[name] = rows + [_ent(v, 3, ROW16_NEW_RID[name][v], SCP_COND) for v in (6, 7)]   # icons: text is cut off
    data = b"".join(menu_new)
    a_new = DATA_AT + len(data)
    data += b"".join(scp["A"])
    b_new = DATA_AT + len(data)
    data += b"".join(scp["B"])
    # SCP pop-up strip (row 16): stock icon entries + two kind-5 inline-text entries, strings behind the lists
    r16 = {}
    for name, addr in (("A", ROW16_A), ("B", ROW16_B)):
        rows = stock_list(addr, 5, 3, ROW16_COND)
        if [struct.unpack_from("<I", r)[0] for r in rows] != [1, 3, 2, 9, 4]:      # stock order; lookup by value
            raise RuntimeError(f"feature_aspect_pano: row-16 list {name} values not stock")
        r16[name] = rows
    r16_a = DATA_AT + len(data)
    r16_b = r16_a + 12 * 7
    str_at, strings = {}, b""
    for value, text in ROW16_TEXT:
        str_at[value] = r16_b + 12 * 7 + len(strings)
        strings += text + b"\0"
    for name in ("A", "B"):
        data += b"".join(r16[name] + [_ent(v, 3, ROW16_NEW_RID[name][v], ROW16_COND) for v, _ in ROW16_TEXT])
    data += strings
    data += b"\xff" * (len(data) & 1)

    # pixel-size readout: 7-column copy (ids 1,3,2,4,9,6,7); 6/7 = the capture sizes this module writes
    if at(RD_IDS, 10) != struct.pack("<5H", 1, 3, 2, 4, 9):
        raise RuntimeError("feature_aspect_pano: size readout id table not stock")
    tables = json.loads((HERE / "tables.json").read_text())["edits"]
    caps = {int(t["addr"], 16): t for t in tables}
    rows_new, keys = b"", []
    for i in range(10):
        key, *wh = struct.unpack("<11H", at(RD_ROWS + 22 * i, 22))
        w, h = wh[:5], wh[5:]
        keys.append(key)
        src = RD_SRC.get(key)
        if src is None:
            raise RuntimeError(f"feature_aspect_pano: size readout key {key} unknown")
        new6 = []
        for value, addr in ((6, src), (7, src + 12)):
            vid, vw, vh = struct.unpack("<III", bytes.fromhex(caps[addr]["new"]))
            if vid != value:
                raise RuntimeError(f"feature_aspect_pano: capture row {addr:#x} is not id {value}")
            new6.append((vw, vh))
        for j, vid in enumerate((1, 3, 2, 4, 9)):     # capture table rows are indexed by id
            got = struct.unpack("<III", at(src + 12 * (vid - 6), 12))
            if got != (vid, w[j], h[j]):
                raise RuntimeError(f"feature_aspect_pano: readout key {key} id {vid} {w[j]}x{h[j]} != capture "
                                   f"row {got} of the table at {src:#x}")
        rows_new += struct.pack("<15H", key, *w, new6[0][0], new6[1][0], *h, new6[0][1], new6[1][1])
    if keys != [0, 13, 11, 8, 7, 6, 5, 3, 20, 21]:
        raise RuntimeError(f"feature_aspect_pano: size readout keys {keys} not stock")
    ids_new = DATA_AT + len(data)
    data += struct.pack("<7H", 1, 3, 2, 4, 9, 6, 7)
    rows_at = DATA_AT + len(data)
    data += rows_new
    if DATA_AT + len(data) > STUB_AT or at(DATA_AT, len(data)) != b"\xff" * len(data):
        raise RuntimeError("feature_aspect_pano: data window not free")
    edit(DATA_AT, data, f"option lists in Sec 6 ext: main menu 8 @{DATA_AT:#x}, SCP A' 7 @{a_new:#x}, "
                        f"B' 7 @{b_new:#x} (+6 XPan, +7 21:9, icons), row-16 A' @{r16_a:#x} B' @{r16_b:#x}, "
                        f"size readout ids @{ids_new:#x} rows @{rows_at:#x}", expect=b"\xff" * len(data))
    edit(MENU_DESC + 2, struct.pack("<HI", 8, DATA_AT), "main-menu Image Aspect descriptor: count 6 -> 8, list -> ext")
    edit(SCP_REC + 2, struct.pack("<HII", 7, a_new, b_new), "SCP/Live Control 270 record: count 5 -> 7, lists -> ext")
    edit(ROW16 + 4, struct.pack("<III", r16_a, r16_b, 7), "Lv_Control row 16 (SCP aspect strip): 7-entry A'/B' in ext")

    # -- pixel-size title readout -----------------------------------------------------------------------
    new_base = {"ids": ids_new, "rows": rows_at}
    for lit, old, kind, off in RD_LITS:
        if at(lit - 2, 1) != b"\xfc":
            raise RuntimeError(f"feature_aspect_pano: size readout literal {lit:#x} opcode not stock")
        edit(lit, struct.pack("<I", new_base[kind] + off), f"size readout literal @{lit:#x} -> {kind}'+{off}",
             expect=struct.pack("<I", old))
    for a, old, new, why in RD_IMMS:
        edit(a, bytes.fromhex(new), f"size readout {why}", expect=bytes.fromhex(old))

    # -- capture-side tables (upstream values, byte-checked) ----------------------------------------------
    for t in tables:
        edit(int(t["addr"], 16), bytes.fromhex(t["new"]), f"{t['why'][:110]} [E-P7 {t['ep7']}]",
             expect=bytes.fromhex(t["expect"]))

    # ORF AspectFrame: ids 6/7 (index 5/6) -> width-limited case
    if [u32(ORF_JT + 4 * i) for i in range(9)] != [0x603F8D6A, ORF_W, ORF_W, ORF_H, ORF_H, ORF_H, ORF_H, ORF_W, ORF_H]:
        raise RuntimeError("feature_aspect_pano: ORF AspectFrame jump table not stock")
    edit(ORF_JT + 20, struct.pack("<II", ORF_W, ORF_W), "ORF AspectFrame ids 6/7 -> width-limited case 0x603f8d11")
    # S6 fit group: ids 6/7 -> height-scaled (wide) group like 2/3/10
    if [u32(S6_JT + 4 * i) for i in range(11)] != [0x60872FF7, S6_W, S6_H, S6_H] + [S6_W] * 6 + [S6_H]:
        raise RuntimeError("feature_aspect_pano: S6 fit-group jump table not stock")
    edit(S6_JT + 24, struct.pack("<II", S6_H, S6_H), "S6 fit group ids 6/7 -> wide group 0x60872fe7")
    # S5 UI ratio switch: immediates of the dead 7:6 / 6:5 cases
    for a, stock_hex, new_hex in (S5_ID6, S5_ID7):
        edit(a, bytes.fromhex(new_hex), f"S5 ratio switch case @{a:#x} -> {'65:24' if a == S5_ID6[0] else '21:9'}",
             expect=bytes.fromhex(stock_hex))
    # S1-S4, S10: rewrite the dead 5:4 / 7:6 / 6:5 blocks (15 B) as the 6/7 cases; 5 -> default; 8 untouched
    for name, jt, p, wpre, hpre, join, dflt in SWITCHES:
        stock = at(p, 15)
        if (stock[0], stock[1:3], stock[3], stock[5], stock[6:8], stock[8], stock[10], stock[11:13], stock[13]) != (
                wpre, (640).to_bytes(2, "little"), 0xCA, wpre, (560).to_bytes(2, "little"), 0xCA,
                wpre, (576).to_bytes(2, "little"), 0xCA):
            raise RuntimeError(f"feature_aspect_pano: {name} 5:4/7:6/6:5 case blocks at {p:#x} not stock")
        jtv = [u32(jt + 4 * i) for i in range(9)]
        if jtv[0] != dflt or jtv[5:9] != [p, p + 5, p + 10, p + 15]:
            raise RuntimeError(f"feature_aspect_pano: {name} jump table {jt:#x} not stock ({[hex(x) for x in jtv]})")
        off = join - (p + 11)
        if not -128 <= off < 128:
            raise RuntimeError(f"feature_aspect_pano: {name} join out of bra range")
        blk = (bytes([hpre]) + XPAN_H.to_bytes(2, "little") + b"\xca\x05"       # id 6: H 240; bra P+8
               + bytes([hpre]) + WIDE_H.to_bytes(2, "little")                   # id 7: H 272 (falls through)
               + bytes([wpre]) + W640.to_bytes(2, "little") + bytes([0xCA, off & 0xFF]) + b"\xcb\xcb")
        edit(p, blk, f"{name} 640-class switch: dead 5:4/7:6/6:5 blocks -> id 6 640x{XPAN_H} / id 7 640x{WIDE_H}")
        edit(jt + 20, struct.pack("<III", dflt, p, p + 5), f"{name} jump entries 5 -> default, 6/7 -> new blocks")

    # -- live view / AF / AE: 16:9 ----------------------------------------------------------------------
    if at(PAIR_U8 - 6, 12).hex() != "100906060504070606050705":
        raise RuntimeError("feature_aspect_pano: u8 ratio pair table not stock")
    edit(PAIR_U8, bytes.fromhex("10091009"), "LV/AF u8 ratio pair ids 6/7 (7:6, 6:5) -> 16:9 (.data, RAM copy)")
    if at(PAIR_U16 - 12, 16).hex() != "10000900060006000500040007000600":
        raise RuntimeError("feature_aspect_pano: u16 ratio pair table not stock")
    edit(PAIR_U16, bytes.fromhex("1000090010000900"), "u16 ratio pair ids 6/7 -> 16:9")
    row169 = at(GRID320 - 24, 8)
    if row169.hex() != "000040011e00d200":
        raise RuntimeError("feature_aspect_pano: 320x240 bounds id 3 row not stock")
    edit(GRID320, row169 * 2, "320x240 per-aspect bounds ids 6/7 -> the 16:9 row")
    # CapThr output box: ids 6/7 -> the true XPan / 21:9 band (640x240 / 640x272), matching the image-job crop.
    # Assembled from source; the dead 5:4 / 7:6 / 6:5 / 7:5 case blocks (ids 5..8) are rewritten in place.
    for name, blk_at, jt, reg, ws, hs, join in LV_BOXES:
        stock = at(blk_at, 20)
        if stock != LV_STOCK_BLOCK:
            raise RuntimeError(f"feature_aspect_pano: {name} dead case blocks at {blk_at:#x} not stock")
        ent = [u32(jt + 4 * i) for i in range(9)]
        if ent[5:9] != [blk_at, blk_at + 5, blk_at + 10, blk_at + 15] or ent[3] == ent[4]:
            raise RuntimeError(f"feature_aspect_pano: {name} jump table {jt:#x} entries 5..8 not stock")
        dflt = ent[0]
        def movh(v):    # the assembler picks a 2-byte imm8 form for a1; keep the 3-byte imm16 form of the stock cases
            return f" .byte 0x25,{v & 255},{v >> 8}\n" if reg == "a1" else f" mov {v},{reg}\n"
        src = (" .am33_2\n .text\n .global _start\n_start:\n" + movh(XPAN_H) + " bra L7\n" + movh(WIDE_H)
               + f"L7:\n mov {W640},d0\n mov d0,({ws},sp)\n mov {reg},({hs},sp)\n bra Join_\n nop\n nop\n nop\n"
               f" .space {join - (blk_at + 20)}\nJoin_:\n nop\n")      # label at the real join address
        blob, _ = assemble_asm(src, blk_at, {}, audit=True)
        blob = blob[:20]
        if len(blob) != 20 or blob.hex() != LV_NEW_BLOCK[name]:
            raise RuntimeError(f"feature_aspect_pano: {name} assembled block {blob.hex()} != spec")
        edit(blk_at, blob, f"{name} CapThr LV output: dead 5:4/7:6/6:5/7:5 blocks -> id 6 640x{XPAN_H} / id 7 640x{WIDE_H}")
        edit(jt + 20, struct.pack("<IIII", dflt, blk_at, blk_at + 5, dflt),
             f"{name} CapThr jump entries 5/8 -> default (640x480), 6/7 -> new blocks")
    for tb in AFWIN:
        rows = [at(tb + 4 * i, 4) for i in range(11)]
        if rows[6] != b"\0" * 4 or rows[7] != b"\0" * 4 or rows[3] == b"\0" * 4:
            raise RuntimeError(f"feature_aspect_pano: AF window table {tb:#x} not stock")
        edit(tb + 24, rows[3] * 2, f"AF window table {tb:#x} ids 6/7 (0,0) -> 16:9 row")
    for (start, cases, fall), stock_hex in zip(AFDIM, AFDIM_STOCK):
        if at(start - 2, 2).hex() != "f042" or at(start, 26).hex() != stock_hex:
            raise RuntimeError(f"feature_aspect_pano: AF rows/cols chain {start:#x} not stock")
        code = b""
        for tgt, ids in cases:
            for i in ids:
                pc = start + len(code) + 2
                code += bytes([0xA0, i, 0xC8, (tgt - pc) & 0xFF])
        pc = start + len(code)
        code += bytes([0xCA, (fall - pc) & 0xFF])
        if len(code) != 26:
            raise RuntimeError(f"feature_aspect_pano: chain {start:#x} rewrite is {len(code)} B, not 26")
        edit(start, code, f"AF rows/cols chain {start:#x}: ids 6/7 -> 16:9 case; misses -> the 1/2 result (stock "
                          "result without the log call)")

    # -- hooks (Sec 6 sites -> Sec 6 ext stubs) ----------------------------------------------------------
    syms = {}
    for name, site, stock_hex, resume in HOOKS:
        if at(site, len(stock_hex) // 2).hex() != stock_hex:
            raise RuntimeError(f"feature_aspect_pano: hook {name} site {site:#x} not stock")
        ctx = HOOK_CONTEXT[name]
        if at(resume, len(ctx) // 2).hex() != ctx:
            raise RuntimeError(f"feature_aspect_pano: hook {name} resume context {resume:#x} not stock")
        syms[f"E140_{name.upper()}_RET"] = resume
    src = (HERE / "aspect_pano.s").read_text()
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > DATA_AT or at(CODE_AT, len(blob)) != b"\xff" * len(blob):
        raise RuntimeError(f"feature_aspect_pano: code ({len(blob)} B) overflows {CODE_AT:#x}..{DATA_AT:#x}")
    edit(CODE_AT, blob, f"AF/overlay lookup stubs in Sec 6 ext ({len(blob)} B)", expect=b"\xff" * len(blob))
    for name, site, stock_hex, _resume in HOOKS:
        jb, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", site, {"tgt": out[name]},
                             audit=False)
        n = len(stock_hex) // 2
        if len(jb) != 5:
            raise RuntimeError(f"feature_aspect_pano: {name} jmp is {len(jb)} B")
        edit(site, jb + b"\xcb" * (n - 5), f"hook {name} @{site:#x} -> {out[name]:#x}",
             expect=bytes.fromhex(stock_hex))

    # -- filled-box label records for XPan / 21:9 (docs/xpan_labels.md) --------------------------------------
    # stock: osd_bitmap_get = mov d0,d1; exthu d1; cmp 0,d1; bne SITE; mov 0,a0; bra end; SITE: mov (..),a0;
    # exthu d0; asl2 d0; add d0,a0; retf [],0. The only branch into the 6 bytes is the bne to the first one.
    if (at(0x60D0C4FF, 10).hex() != "811da500c90690 00ca0c".replace(" ", "")
            or at(BITMAP_GET_SITE, 6) != BITMAP_GET_STOCK
            or at(BITMAP_GET_RESUME, 7).hex() != "1c54f160de0000"):
        raise RuntimeError("feature_aspect_pano: osd_bitmap_get 0x60d0c4ff / site 0x60d0c509 bytes not stock")
    mem = label_icons()
    stub = resolver_stub()
    for i, c in enumerate(stub):
        assert STUB_AT + i not in mem
        mem[STUB_AT + i] = c
    addrs = sorted(mem)
    i = 0
    while i < len(addrs):
        j = i
        while j + 1 < len(addrs) and addrs[j + 1] == addrs[j] + 1:
            j += 1
        lo, hi = addrs[i], addrs[j] + 1
        edit(lo, bytes(mem[x] for x in range(lo, hi)), f"XPan/21:9 filled-box label data ({hi - lo} B)",
             expect=b"\xff" * (hi - lo))
        i = j + 1
    jmp = b"\xdc" + struct.pack("<i", STUB_AT - BITMAP_GET_SITE) + b"\xcb"
    edit(BITMAP_GET_SITE, jmp, f"osd_bitmap_get hook @{BITMAP_GET_SITE:#x} -> RID 0x7e00..0x7e03 resolver {STUB_AT:#x}",
         expect=BITMAP_GET_STOCK)

    # -- SCP aspect tile + live-view info icon for XPan / 21:9 (docs/xpan_scp_tile.md) ---------------------------
    scp_data = scp_tile_data(at)
    edit(SCP_AT, scp_data, f"SCP aspect tile + LV info icon data ({len(scp_data)} B): PTRS' @{SCP_AT:#x}, 106x31 records "
                           f"RID {SCP_RIDS[0]:#x}/{SCP_RIDS[1]:#x}, 7-entry state tables and image lists, style zeros",
         expect=b"\xff" * len(scp_data))
    scp_vt = SCP_AT + 24 + 48
    scp_il = scp_vt + 56
    scp_style = SCP_AT + SCP_STYLE_OFF
    lv_vt = scp_style + 16
    lv_il = lv_vt + 56
    for lit, old, cnt in SCP_STATE_STOCK:
        edit(lit, struct.pack("<I", scp_vt), f"SCP aspect state table literal @{lit:#x} -> 7 entries",
             expect=struct.pack("<I", old))
        edit(cnt, b"\x85\x07", "SCP aspect state table count 6 -> 7", expect=b"\x85\x06")
    edit(SCP_WIDGET, struct.pack("<BBHII", 2, 7, 0, scp_il, scp_style), "SCP aspect tile widget: 7 images",
         expect=bytes.fromhex("02050000f47e0861447f0861"))
    for (lit, old, cnt, n0, n1), new_vt in zip(LV_TABLE_SITES, (lv_vt, lv_vt + 8)):
        edit(lit, struct.pack("<I", new_vt), f"LV aspect icon state table literal @{lit:#x}", expect=struct.pack("<I", old))
        edit(cnt, bytes([0x8A, n1]), f"LV aspect icon state table count {n0} -> {n1}", expect=bytes([0x8A, n0]))
    edit(LV_WIDGET, struct.pack("<BBHII", 2, 7, 0, lv_il, scp_style), "LV aspect icon widget: 7 images",
         expect=bytes.fromhex("02050000b044076100450761"))
    edit(LV_SELECT_SITE, LV_SELECT_NEW, "LV aspect icon draw: state -> image index (2,4,6,5,3 -> 0,1,2,4,3; 7 -> 5, 9 -> 6)",
         expect=LV_SELECT_STOCK)

    return {"name": "feature_aspect_pano", "edits": edits, "allowlisted_sites": allow,
            "symbols": {k: hex(v) for k, v in out.items()},
            "data": {"menu_list": hex(DATA_AT), "scp_a": hex(a_new), "scp_b": hex(b_new), "values": hex(VLIST_NEW),
                     "row16_a": hex(r16_a), "row16_b": hex(r16_b), "size_ids": hex(ids_new),
                     "size_rows": hex(rows_at)}}
