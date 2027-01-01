"""feature_screenshot: button function "Screenshot" (Custom Menu B, Button Function). See shot.c, glue.s and
port/docs/screenshot.md. E140 has an unused function 3265 (a name in every menu and help table, no action, in no list of
allowed values); this module gives it new texts and a place in the lists of the buttons, and takes its key events out."""
from __future__ import annotations

import base64
import re
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
FUNC = 3265
LIST_ENTRY = (FUNC, (209, 210, 211, 218))          # value list records of settings 47 (AEL/AFL), 49 (magnifier), 48 (movie button), 56 (L-Fn)
LABEL, HELP = b"Screenshot", b"Save this screen to the card."
ROWS = (                                           # {function, kind, text id, base}: kind 5 = plain text at an address
    (0x6119D44C, 3, 841, LABEL, "menu option"),
    (0x611AA084, 3, 841, LABEL, "menu option (second tree)"),
    (0x611B8780, 3, 7414, LABEL, "help title"),
    (0x611B8A50, 4, 3483, HELP, "help text"),
)
DISPATCH, DISPATCH_END = 0x60F25A24, 0x60F26000    # {function, action, group}: ours must not be there
SITE, SITE_OLD, RESUME = 0x602D70B4, "dd5c4103008008", 0x602D70BB          # call 0x6030b210,[d2],8

# Fixed room in the Sec 6 extension (module_layout.SEC6_EXT_WINDOWS); what does not fit goes to the relocation window.
WINDOWS = ((0x61228400, 0x61228C00), (0x61228D40, 0x61229000), (0x61229E10, 0x6122A000),
           (0x61224D80, 0x61224F00))
# State: 0x5C B from fw_malloc, allocated and zeroed by sh_hook at the first key event of a power-on. Only its address is at a
# fixed place: STP, a 4 B pad of the main .bss (cleared at every start) below the lens context buffer, behind
# feature_lens_corr's switch. (A state at the fixed 0xa2aea600 is the suspect of the camera fail, docs/v0.5.2_screenshot_s1.md.)
STP, STATE_LEN = 0xA2682CDC, 0x94          # 0x5C: + base (address of the block used), 2026-12-24; 0x94: + the sign, crcs
FIXED_RAM_RANGES = [(STP, STP + 4)]
# The sign's code (sections .sh_sign*) goes to the Section 1 extension only: nothing new in the Sec 6 windows.
OWN_ROOM = (".sh_sign",)


# Stock calls that take and return their values as the C compiler does: name -> address, saved registers, frame.
CALLS = {
    "fw_malloc": (0x60022782, "", 4), "fw_key": (0x60116927, "d2,d3,a2,a3", 24),
    "fw_flush": (0x60066593, "d2,d3", 16), "fw_lock": (0x6006A932, "d2", 8), "fw_unlock": (0x6006A97B, "d2", 8),
    "fw_mode": (0x600668C1, "", 0), "fw_mode_set": (0x600668D1, "d2,d3,a2", 20),
    "fw_sleep": (0x60051A35, "d2", 8), "fw_wait": (0x60036E23, "d2,d3,a2,a3", 20), "fw_wake": (0x600519C5, "d2,d3", 24),
    "fw_block_at": (0x603E89C9, "d2,d3,a2,a3", 44), "fw_block_free": (0x603E87E0, "", 4),
}


def through_pointer(c: str) -> str:
    """shot.c and the compiler see the state as the object _ST; its address is only known at run time (at SH_STP). Each
    access goes through that pointer. mov and movm leave the flags alone; the one `add` follows code with no live flags."""
    def one(m):
        a, b = m.group(1), m.group(2)
        src, dst = (re.fullmatch(r"\(_ST(?:\+(\d+))?\)", x) for x in (a, b))
        if src:                                                    # load
            n, r = src.group(1) or 0, b
            if r.startswith("a"):
                return f"\tmov (SH_STP),{r}\n\tmov ({n},{r}),{r}"
            return f"\tmovm [a2],(sp)\n\tmov (SH_STP),a2\n\tmov ({n},a2),{r}\n\tmovm (sp),[a2]"
        if dst:                                                    # store
            n, t = dst.group(1) or 0, "a3" if a == "a2" else "a2"
            return f"\tmovm [{t}],(sp)\n\tmov (SH_STP),{t}\n\tmov {a},({n},{t})\n\tmovm (sp),[{t}]"
        addr = re.fullmatch(r"_ST(?:\+(\d+))?", a)                  # address
        if not addr:
            raise RuntimeError(f"feature_screenshot: unknown use of the state: {m.group(0)}")
        return f"\tmov (SH_STP),{b}" + (f"\n\tadd {addr.group(1)},{b}" if addr.group(1) else "")
    c = re.sub(r"^\tmov ((?:\(_ST[^)]*\)|_ST[^,]*|[ad]\d)),(\S+)$",
               lambda m: one(m) if "_ST" in m.group(0) else m.group(0), c, flags=re.M)
    if re.search(r"\b_ST\b", c):
        raise RuntimeError("feature_screenshot: a use of the state is left")
    return c


def source() -> str:
    c = through_pointer((HERE / "shot.gen.s").read_text())
    for name, (_, regs, frame) in CALLS.items():
        c, n = re.subn(rf"\bcall _{name},\[\],0", f"call E140_{name},[{regs}],{frame}", c)
        if not n:
            raise RuntimeError(f"feature_screenshot: {name} is not used")
    # newer compilers write byte strings as .base64, which older assemblers do not know
    c = re.sub(r'\.base64\s+"([^"]*)"', lambda m: ".byte " + ",".join(map(str, base64.b64decode(m[1]))), c)
    # sections named .text.* would all be put into .text by the linker
    return re.sub(r"(\.section\s+)\.text\.", r"\1.sh_", c + "\n" + (HERE / "glue.s").read_text())


def stock_symbols(cfg: dict) -> dict:
    svc = cfg["services"]
    return {"E140_KEY_FILTER": 0x6030B210, "E140_FOPEN": svc["fopen"], "E140_FCLOSE": svc["fclose"], "E140_FWRITE": svc["fwrite"],
            "E140_FREMOVE": 0x60635130, "E140_MEDIA_STATUS": 0x60635F50, "E140_PROP_GETTER": svc["prop_getter"],
            "E140_WINMAP": svc["bus_winmap"], "E140_BLOCK_GET": 0x603E86D4, "E140_TASK_CREATE": 0x60051D66}


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError("feature_screenshot requires layout v2 with feature_sec6_ext")
    reloc = helpers.get("reloc1") or reloc       # the Section 1 extension (copied first) has more room than the Sec 6 window
    edits: list[dict] = []
    allow: list[tuple[int, int]] = []

    def at(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base:addr - base + n]) if addr - base + n <= len(main_dec) else b"\xff" * n

    def patch(addr: int, stock: bytes, new: bytes, why: str, *, site: bool = True) -> None:
        if len(new) != len(stock) or (site and at(addr, len(stock)) != stock):
            raise RuntimeError(f"feature_screenshot: unexpected bytes at {addr:#x}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock.hex(), "new": new.hex(),
                      "why": f"screenshot: {why}"})
        if site:
            allow.append((addr, addr + len(new)))

    for k in range(DISPATCH, DISPATCH_END, 12):
        if struct.unpack("<I", at(k, 4))[0] == FUNC:
            raise RuntimeError("feature_screenshot: the function has a stock action")

    # ---- code: each function is a section of its own; largest first into the first room it fits ----
    src = source()
    names = [n for n in dict.fromkeys(re.findall(r"^\s*\.section\s+(\.sh_[\w.]+|\.rodata)", src, re.M))]
    syms = {"SH_STP": STP, "SH_LEN": STATE_LEN, "SH_WORDS": STATE_LEN // 4, "E140_KEY_RESUME": RESUME, **stock_symbols(cfg),
            **{f"E140_{n}": a for n, (a, _, _) in CALLS.items()}}
    probe = {n: (0x61300000 + 0x1000 * i, 0x61301000 + 0x1000 * i) for i, n in enumerate(names)}
    sized, _ = helpers["assemble_multi_asm"](src, regions=probe, syms=syms, audit=False)
    room = [list(w) for w in WINDOWS]
    regions = {}
    # the hook's own code goes first, into a window: the section gate leads there, and a jump from the Section 1 extension on
    # into the Section 6 code would be a way past the gate (section_gate's reach audit refuses it)
    for n in sorted(names, key=lambda n: (n != ".sh_glue", -len(sized[n]))):
        size, align = len(sized[n]), 4 if n == ".rodata" else 1          # code needs no alignment
        for w in ([] if n.startswith(OWN_ROOM) else room):
            lo = w[0] + align - 1 & -align
            if lo + size <= w[1]:
                regions[n], w[0] = (lo, lo + size), lo + size
                break
        else:
            a = reloc.allocate(f"feature_screenshot{n}", size, align=align)
            regions[n] = (a, a + size)
    secs, sym = helpers["assemble_multi_asm"](src, regions=regions, syms=syms, audit=False)
    for n, (a, _) in regions.items():
        if n != ".rodata":
            helpers["audit_mn10300_code"](secs[n], a, f"feature_screenshot {n}")
            helpers["audit_forbidden_ext_forms"](secs[n], a, f"feature_screenshot {n}")
            helpers["audit_no_image_stores"](secs[n], a, f"feature_screenshot {n}")
        patch(a, b"\xff" * len(secs[n]), secs[n], f"{n} ({len(secs[n])} B)", site=False)
    patch(SITE, bytes.fromhex(SITE_OLD), b"\xdc" + struct.pack("<i", sym["sh_hook"] - SITE) + b"\xcb\xcb",
          "key events: a press of a Screenshot button")

    # ---- texts and value lists ----
    where = {}
    for text in (LABEL, HELP):
        data = text + b"\0" * (4 - len(text) % 4)
        where[text] = reloc.allocate(f"feature_screenshot_text{len(where)}", len(data))
        patch(where[text], b"\xff" * len(data), data, "text", site=False)
    for row, kind, ident, text, why in ROWS:
        stock = at(row, 12)
        if struct.unpack("<IHH", stock[:8]) != (FUNC, kind, ident):
            raise RuntimeError(f"feature_screenshot: row {row:#x} is not stock")
        patch(row, stock, struct.pack("<IHHI", FUNC, 5, 0, where[text]), why)
    if "feature_lens_corr" not in helpers["selected_modules"]:      # otherwise that module makes the lists, with ours in them
        scp = [helpers["load_module"]("feature_btn_fn").SCP_LIST_ENTRY] if "feature_scp_button" in helpers["selected_modules"] else []
        helpers["load_module"]("feature_lens_corr").value_lists(at, patch, [*scp, LIST_ENTRY], helpers["selected_modules"])

    return {"name": "feature_screenshot", "edits": edits, "allowlisted_sites": allow,
            "symbols": {"shot_state_ptr": hex(STP), "shot_key": hex(sym["_shot_key"]), "shot_task": hex(sym["_shot_task"])}}
