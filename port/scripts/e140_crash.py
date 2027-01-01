#!/usr/bin/env python3
"""Decode EM10MOD/CRASH.BIN, the crash record of port/patches/feature_crash_log (port/docs/crash_log.md).

Offline, reads the file only:
  python3 port/scripts/e140_crash.py /path/to/CRASH.BIN [--spec port/releases/<tag>/edits.json]

The file is three slots of SLOT bytes (3 x 3,132 = 9,396 B), one per CPU; a slot without a record is zeros.
For each record it prints the cause, CPU, task (E140 static task tables), PC / SP / PSW and registers,
where the PC lies (verified and ep7-lead symbols from port/config/e140_atlas.json, Caduceus section-tail
claims, and with --spec the exact edit and Caduceus symbol), code addresses on the interrupted stack,
the last entries of E140's stock capture-history rings (CPU0 + CPU2), and E140's 128-B heap state block P.
The layout constants below are the single source of truth shared with port/patches/feature_crash_log/patch.py.
"""
from __future__ import annotations

import argparse
import json
import re
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# ---------------------------------------------------------------- the format (version 1), little-endian words
MAGIC_OK, MAGIC_BUSY = b"CRSH", b"BRSH"    # complete (written last) / busy (= OK - 1)
VERSION = 1
NCPU = 3
O_MAGIC, O_SUM = 0x00, 0x04                # u32 sum of BODY..SLOT
O_LATER, O_L_NMI, O_L_SYS, O_L_PC = 0x08, 0x0C, 0x10, 0x14
BODY = 0x18
O_INFO = 0x18                              # version | cpu << 8 | flags << 16
O_NMI, O_SYS = 0x1C, 0x20                  # (0x8900) NMIINTREG, (0x8044) SYSERRREG
O_TID, O_TCB = 0x24, 0x28                  # task id (TCB +16, s16) or -1; current-TCB pointer
O_XCODE = 0x2C                             # (0x8ff000b0) system-down code
O_SECT = 0x30                              # (0xa272e474) COPIED sections bitmask
O_STATE = 0x34                             # (0x622ca680): HLS_TID (low16), p_handle_u16 (high16)
O_P, O_GPTR = 0x38, 0x3C                   # heap P or 0; P_LOOKS_PTR (P+8) or 0
O_ABORT, O_RECBLK = 0x40, 0x44             # (0xa26a0890) REC abort word, (0xa26a1aa4) REC working block
O_WMODE = 0x48                             # (0xa2715ff0) bus-window modes, 3 words (CPU0..2)
O_ADDEC = 0x54                             # this CPU's ADDEC regs: ADDR, R DATA, W DATA, STATUS
O_SIZE = 0x64                              # SLOT (0xc3c)
O_BUILD = 0x68                             # build_tag(version) of the firmware that wrote the record
O_FRAMES, FRAMES_LEN = 0x6C, 0xC0          # the three 0x40-B NMI frames at 0x62ae8000
O_RING0, RING_LEN = 0x12C, 0x448           # CPU0 capture-history ring (0xa26a089c)
O_RINGN = 0x574                            # CPU2 capture-history ring (0xa26a0ce4) when cpu == 2, else zeros
O_PSTATE, PSTATE_LEN = 0x9BC, 0x80         # E140 heap block P[0..128] (same slot offset as E-P7 O_GRAIN)
O_GRAIN, GRAIN_LEN = O_PSTATE, PSTATE_LEN  # alias for format parity with E-P7
O_STACK, STACK_LEN = 0xA3C, 0x200          # interrupted stack from the frame's SP, else zeros
SLOT = 0xC3C
FILE_LEN = NCPU * SLOT
F_TID, F_PH, F_PM, F_PSTATE, F_RN, F_STK = 1, 2, 4, 8, 32, 64
FLAGS = {
    F_TID: "task read",
    F_PH: "P handle in pool1 range",
    F_PM: "P holds 'E14P' + handle echo",
    F_PSTATE: "P[0..128] copied",
    F_RN: "CPU2 ring copied",
    F_STK: "stack copied",
}
assert O_BUILD + 4 == O_FRAMES and O_FRAMES + FRAMES_LEN == O_RING0 and O_RING0 + RING_LEN == O_RINGN
assert O_RINGN + RING_LEN == O_PSTATE and O_PSTATE + PSTATE_LEN == O_STACK and O_STACK + STACK_LEN == SLOT
assert SLOT % 4 == 0 and int.from_bytes(MAGIC_OK, "little") - int.from_bytes(MAGIC_BUSY, "little") == 1

IMAGE = (0x60020020, 0x6191FFE0)
NMI_BITS = {1: "EXT_NMI", 2: "WATCHDOG_TIMEROVER", 4: "FATAL_SYSTEM_ERROR"}
SYS_BITS = {4: "MISSA", 8: "UNIMP", 0x20: "MEM", 0x200: "UNIMPEX"}
XCODE = {
    1: "CPU1 took an NMI",
    2: "CPU1 ADDEC",
    3: "Heap Destroy",
    4: "CPU2 took an NMI",
    5: "CPU2 ADDEC",
    0x10: "ARM",
    0x20: "COMMON",
    0x30: "SCPU",
    0x50: "WiFi",
    0x60: "BLE",
}
LETTER = {
    "F": "REC_FILE",
    "I": "REC_IMAGE",
    "M": "REC_MAIN",
    "P": "REC_PREPRO",
    "S": "REC_SOUND",
    "V": "REC_VIEW",
    "E": "REC_EXT",
    "v": "REC_PRE_V1",
    "i": "REC_PRE_I1",
    "p": "IMG_PRECON",
    "B": "REC_PROGRESS",
    "m": "REC_MAIN_CPU2",
    "z": "REC_PRE_V1_CPU2",
    "x": "REC_VIEW_CPU2",
    "?": "another task",
}
STAGE_NOTE = {
    **{(c, 60): "begin" for c in "IiF"},
    **{(c, 62): "end" for c in "IiF"},
    **{(c, 91): "begin" for c in "vV"},
    **{(c, 93): "end" for c in "vV"},
    ("M", 101): "dispatch",
}
SD_STATE_NAME = {0: "trying", 1: "loaded", 0xFF: "failed"}
LG_ON_NAME = {0: "unchecked", 1: "DEBUG.TXT found", 2: "DEBUG.TXT absent"}

# Proven E140 Caduceus injection regions (used when --spec is not supplied)
E140_CLAIMS = [
    (0x60210078, 0x60210800, "Sec 1 tail (core / v2 gates / cl_nmi)"),
    (0x60210800, 0x60220800, "Sec 1 extension (v0.5.2+: gates / btn_fn)"),
    (0x60220800, 0x6023F800, "Sec 1 extension part 2 (v0.5.4+, feature_sec1_ext2)"),
    (0x6055B690, 0x6055B800, "Sec 2 tail (section gates)"),
    (0x605B18C0, 0x605B2000, "Sec 3 tail (feature_sd_loader / entry_cc)"),
    (0x607477C0, 0x60747800, "Sec 4 tail"),
    (0x60B8EE40, 0x60B8F000, "Sec 5 tail (feature_grain)"),
    (0x6121BD88, 0x6121C000, "Sec 6 tail (step-3 text / halation_cpu)"),
    (0x6121C000, 0x6122C000, "Sec 6 ext (atlas / art_ux / reloc / gamma / min_ss / crash_log / gates)"),
    (0x61378C68, 0x61379000, "Sec 7 tail"),
    (0x6143A1D4, 0x6143A800, "Sec 9 tail (ART labels)"),
]

# E140 v1.1 static task tables (port/docs/crash_log.md section 5.4: 0x613feff0, 0x614000b2, 0x614008aa)
# Note: E140 CPU0 has no ICTLOG task (137 = DBG_OUT .. 142 = PWR_STANDBY); CPU1 has 38 = DBG_MESSAGE_CPU1.
TASKS = [
    dict(enumerate(
        """- BOOT_CPU0 DCFPROC_SUB WIFI_REMOCON_THROUGH TPC_CAMC ADJ ADJSLF AUD_WATCH_DOG BAS_MAIN BAS_RCU_SRV
        BCHK_BATT BCHK_MAIN CAM_MAIN DPS_MAIN FACE_FD FACE_MAIN FILECLBK FILEFGND FIRMUP_SRV HPROC_PROC IMG_PRECON
        LENS_FIRM_UP LENS_FLASH PER_CCD_TEMP_MAIN PER_IN SYS_WDT PLAY_IMAGE PLAY_LOAD PLAY_MAIN PLAY_SOUND REC_FILE
        REC_IMAGE REC_MAIN REC_PREPRO REC_SOUND SAICAS SC_TTIMER SERV_MAIN STB_CHARGE TPC TPC_DATA UI_OUT USRSTART5
        USRSTART2 USRSTART4 USRSTART3 USRSTART_LOAD PROCLOG DISP_FRAME AUD_LATE_RISER BTSTK_TSKID BTTIM_TSKID
        BTEVU_TSKID BTAPL_TSKID BT_CTRL BTIAP_TSKID OBEX OBEX_ACP DISPLAY EFFECT EFFECT_EXE HIGHLEVEL_MAIN CA_MAIN
        PER_ROTATE PTPCOM PTPASYNC TPC_LANG C3D EYEFI PER_EYE_SENSOR C3D_EXE_BRIDGE SPC_TIMER ISEQ_MAIN
        MDET_CALC_FLAME_VECTOR AVM_FILE_IF HDMITOP_CEC AUTOMATIC_DIMMER REC_PRE_I1 MOVP_MAIN MOVP_VIDEO MOVP_AUDIO
        MOVE_MAIN MOVE_VIDEO MOVE_AUDIO ALBM_MAIN PER_SLOPE SPC_MAIN REC_PRE_V1 FIRMUP_CLI AUD_COPY_DATA AUD_MAIN
        TOUCHPANEL UI_IN PER_PCONT USR_FAST_APP BC_MAIN EXP_MOVIE FCS_MOVIE LENS_ASKDATA LENS_COMMAND LENS_MAIN
        PC_EVENT PC_HOSTCOM PC_PCMRECLINK PC_PTP PC_UAM PC_USB PC_USBSRV REC_VIEW STB_EXTERNAL STB_SEQ TAKE_EXPOSE
        TAKE_FOCUS TAKE_FUNC TAKE_FUNC_CP TAKE_MAIN FIRMUP_LED REC_EXT ZOOM ISEQ_CPU TAKE_MOV TPC_CAMC_FILEADD
        TAKE_MAIN_CP MOVE_TRIM MOVE_FILEREAD MOVE_FILEWRITE PLAY_DECODE PLAY_LOAD_DRAW TAKE_PROXY REC_PROGRESS
        MOVE_TIMELAPSE ACC_MAIN PLAY_SOUND_BGM ISEQ_SUB ISEQ_SWPA_PROC ISEQ_SWPA_POS ACC_SENS_MAIN DBG_OUT
        CPUCONN_CPU0 CPUCALL_CPU0 S_SHELL U_SHELL PWR_STANDBY""".split()
    )),
    {
        1: "BOOT_CPU1", 2: "C3D_EXE", 3: "SCHEAP_DEBUG", 4: "C3D_UPDATE", 5: "WIFI_MNGR",
        6: "WIFI_REMOCON_PROXY", 7: "WIFI_RELEASE_PUSH", 8: "IMGPRO_MDL_WORK", 9: "AVM_COM",
        10: "AVM_P1_VIDEO", 11: "AVM_P2_VIDEO", 12: "AVM_P1_AUDIO", 13: "AVM_P2_AUDIO",
        14: "AVM_FILE_MAIN", 15: "CONTEST_CPU1", 16: "FACE_BEAUTY", 17: "WIFI_REMOCON_CGI",
        18: "WIFI_REMOCON_THROUGH_IS", 19: "FILEISCAM", 20: "WIFI_ISC_BSDAPI_RX", 21: "WIFI_ISC_BSDAPI_TX",
        22: "USRSTART_LOAD_1", 23: "WIFI_STREAM", 24: "WIFI_STREAM_SND", 25: "WIFI_STREAM_PIC",
        26: "FCS_IMG_2NDCPU_MAIN", 27: "BLE_HDLR", 28: "SYS_CA9_PWR_MNG", 29: "WIFI_ISC_HTTPD_CGI_TX",
        30: "WIFI_ISC_HTTPD_CGI_RX", 31: "WIFI_ISC_HTTPD_CGI_MAIN", 32: "PTPIP", 33: "PTPIP_CDC",
        34: "PTPIP_EVC", 35: "WIFI_MNGR_REC", 36: "BLE_MAIN_HDLR", 37: "WIFI_MNGR_REBOOT",
        38: "DBG_MESSAGE_CPU1", 39: "CPUCONN_CPU1", 40: "CPUCALL_CPU1", 41: "S_SHELL_CPU1",
        42: "ASH_RECEIVE_SHELL", 43: "U_SHELL_CPU1", 71: "AVM_DMY_AUDIO", 72: "DSP0", 73: "DSP1",
        **{44 + i: f"AVMDL_THREAD{i:02d}" for i in range(21)},
    },
    dict(enumerate(
        """- BOOT_CPU2 MVR_MAIN MVR_MOVIE CONTEST_CPU2 MVR_IMG1 MVR_CALC MVR_IMG2 MVR_ENC EXP_MOVIE2 MVR_IMG_POST
        MVR_WIFI MVR_RECVIEW AUD_LEVEL_MONITOR MDET_CALC_MAIN MDET_EVENT_SEND_CPU2 WB_MOV SDET REC_MAIN_CPU2
        REC_PRE_V1_CPU2 REC_VIEW_CPU2 USRSTART_LOAD_2 MOVP_AUDIO_SUB MVR_EXEC CPUCONN_CPU2 CPUCALL_CPU2 S_SHELL_CPU2
        U_SHELL_CPU2 AVM_IF_VIDEO""".split()
    )),
]
for _t in TASKS:
    _t.pop(0, None)


def build_tag(version: str) -> int:
    """The 32-bit build tag left at O_BUILD."""
    return zlib.crc32(str(version).encode()) & 0xFFFFFFFF


def u32(b: bytes, o: int) -> int:
    return struct.unpack_from("<I", b, o)[0]


def u16(b: bytes, o: int) -> int:
    return struct.unpack_from("<H", b, o)[0]


def checksum(slot: bytes) -> int:
    return sum(struct.unpack_from(f"<{(SLOT - BODY) // 4}I", slot, BODY)) & 0xFFFFFFFF


def state(slot: bytes) -> str | None:
    """-> None (no record), 'busy', 'ok', or 'damaged' (complete, but checksum differs)."""
    m = bytes(slot[:4])
    if m == MAGIC_BUSY:
        return "busy"
    if m != MAGIC_OK:
        return None
    return "ok" if checksum(slot) == u32(slot, O_SUM) else "damaged"


def bits(v: int, names: dict[int, str]) -> str:
    out = [n for b, n in names.items() if v & b]
    rest = v & ~sum(names)
    return " | ".join(out + ([f"{rest:#x}"] if rest else [])) or "none"


def task_name(cpu: int, tid: int, hls: int) -> str:
    if tid == 0xFFFFFFFF:
        return "not read (bad TCB pointer)"
    t = tid & 0xFFFF
    if t & 0x8000:
        return f"{t - 0x10000} (no task: boot, idle or interrupt)"
    if cpu == 0 and hls and t == hls:
        return f"{t} HLS_EVENT"
    name = TASKS[cpu].get(t & 0xFFF) if cpu < NCPU else None
    num = f"{t}" if t < 0x1000 else f"{t:#x}"
    return f"{num} {name}" if name else f"{num} (not a static task of CPU{cpu})"


# ---------------------------------------------------------------- address symbolizer
class Where:
    def __init__(self, atlas: Path | None = None, spec: Path | None = None):
        self.stock: list[tuple[int, str]] = []
        self.ours: list[tuple[int, str]] = []
        self.claims: list[tuple[int, int, str]] = list(E140_CLAIMS)
        self.edits: list[tuple[int, int, str]] = []
        self.version: str | None = None
        self._syms: list[tuple[int, str]] | None = None

        if atlas and Path(atlas).is_file():
            data = json.loads(Path(atlas).read_text())
            for e in data.get("symbols", []):
                if e.get("kind") in ("func", "code", "site"):
                    name = e["name"]
                    if not e.get("verified", True):
                        name = f"~{name} [ep7-lead]"
                    self.stock.append((int(e["addr"], 16), name))
            self.stock.sort()

        if spec and Path(spec).is_file():
            s = json.loads(Path(spec).read_text())
            cl_meta = s.get("crash_log") or {}
            self.version = cl_meta.get("version") or (s.get("release") or {}).get("fw_version") or s.get("fw_version")
            for e in s.get("edits", []):
                if e.get("kind", "0x100") == "0x100" and not str(e["addr"]).startswith("off:"):
                    lo = int(e["addr"], 16)
                    ln = len(e["new"]) // 2
                    why = e.get("why") or "?"
                    self.edits.append((lo, ln, why))
                    for sym_name, sym_hex in re.findall(r"\b([A-Za-z][A-Za-z0-9_.]*)=0x([0-9a-fA-F]{8})\b", why):
                        self.ours.append((int(sym_hex, 16), sym_name))
            # Collect any explicit symbols dict in top-level metadata (e.g. spec["crash_log"]["symbols"])
            for v in s.values():
                if isinstance(v, dict):
                    for key, d in v.items():
                        if "symbols" in key and isinstance(d, dict):
                            for n, a in d.items():
                                if isinstance(a, str) and a.startswith("0x") and n[:1].isalpha():
                                    self.ours.append((int(a, 16), n))
            self.ours = sorted(set(self.ours))

    @staticmethod
    def _near(tab: list[tuple[int, str]], a: int) -> tuple[int, str] | None:
        lo, hi = 0, len(tab)
        while lo < hi:
            mid = (lo + hi) // 2
            if tab[mid][0] <= a:
                lo = mid + 1
            else:
                hi = mid
        return tab[lo - 1] if lo else None

    def syms(self) -> list[tuple[int, str]]:
        if self._syms is None:
            merged = dict(self.stock)
            merged.update(dict(self.ours))
            self._syms = sorted(merged.items())
        return self._syms

    def describe(self, a: int) -> str:
        if not IMAGE[0] <= a < IMAGE[1]:
            if a >> 28 in (6, 0xA):
                return "RAM, not the main image"
            return "not a main-image address"
        out: list[str] = []
        ed = [(lo, n, why) for lo, n, why in self.edits if lo <= a < lo + n]
        cl = sorted((hi - lo, lo, hi, own) for lo, hi, own in self.claims if lo <= a < hi)
        s = self._near(self.syms(), a)
        if s:
            delta = a - s[0]
            out.append(f"{s[1]}+{delta:#x}" + (" (far: no closer symbol in atlas)" if delta > 0x1000 else ""))
        if ed:
            out.append(f"OURS: edit {ed[0][0]:#x} ({ed[0][2][:72]})")
        elif cl:
            out.append("in Caduceus region " + "; ".join(f"{lo:#x}-{hi:#x} {own}" for _, lo, hi, own in cl[:2]))
        else:
            out.append("stock code" + ("" if self.edits else " (pass --spec edits.json to verify against build)"))
        return ", ".join(out)


# ---------------------------------------------------------------- record decoders
def ring(r: bytes, last: int = 40):
    tail, head = u16(r, 0) & 255, u16(r, 2) & 255
    n = (head - tail) & 255
    out = []
    for k in range(max(0, n - last), n):
        e = r[8 + 4 * ((tail + k) & 255) :][:4]
        c = chr(e[0]) if 32 <= e[0] < 127 else "?"
        out.append((c, e[1], u16(e, 2)))
    over = (u16(r, 6) - u16(r, 4)) & 15
    return tail, head, n, out, over


def pstate_lines(p: bytes, flags: int) -> list[str]:
    if not (flags & F_PSTATE):
        if not (flags & F_PH):
            return ["  not copied: no valid P handle in pool1 range"]
        return ["  not copied: P did not hold 'E14P' + matching handle echo"]
    magic = bytes(p[:4])
    hcopy = u16(p, 4)
    sd_st, sd_tr = p[6], p[7]
    looks_ptr = u32(p, 8)
    looks_meta = u32(p, 12)
    n_looks, looks_ver = looks_meta & 0xFFFF, looks_meta >> 16
    apply_cnt, hsl_cnt, raw_ptr = u32(p, 16), u32(p, 20), u32(p, 24)
    lg_on, lg_sig, crash_done = p[28], p[29], p[30]
    lg_cnt, lg_last_ap, ring_idx = u32(p, 32), u32(p, 36), u32(p, 40)
    return [
        f"  magic {magic!r}  handle {hcopy:#06x}  sd_state {sd_st} ({SD_STATE_NAME.get(sd_st, '?')})  sd_tries {sd_tr}",
        f"  looks_ptr {looks_ptr:#010x}  looks_meta ver={looks_ver} n={n_looks}  raw_ptr {raw_ptr:#010x}",
        f"  apply_count {apply_cnt}  hsl_count {hsl_cnt}  ring_idx {ring_idx}",
        f"  debug_log: lg_on {lg_on} ({LG_ON_NAME.get(lg_on, '?')})  lg_sig {lg_sig:#04x}  crash_done {crash_done}  lg_count {lg_cnt}  lg_last_apply {lg_last_ap}",
    ]


# Stock "watchdog = 1, then spin" reboots (planned: update finished, mode switches). From the #142 safety review, git history
# section 6 (analysis/guess, own disassembly; not camera-confirmed). Each entry is (first PC, last PC) of the spin.
PLANNED_SPINS = (
    (0x601E703D, 0x601E7046, "after a firmware update"),
    (0x6018C99E, 0x6018C99E + 8, "stock reboot at 0x6018c99e"),
    (0x6018C9E4, 0x6018C9E4 + 8, "stock reboot at 0x6018c9e4"),
    (0x60630016, 0x60630016 + 8, "stock reboot at 0x60630016"),
    (0x60767D15, 0x60767D15 + 8, "stock reboot at 0x60767d15"),
    (0x60020887, 0x60020887 + 8, "stock reboot at 0x60020887"),
    (0x60020985, 0x60020985 + 8, "stock reboot at 0x60020985"),
)


def planned_reboot(nmi: int, pc: int) -> str | None:
    """Name of the planned reboot when the cause is exactly WATCHDOG_TIMEROVER at one of the stock spins, else None."""
    if nmi != 2:
        return None
    for lo, hi, name in PLANNED_SPINS:
        if lo <= pc <= hi:
            return name
    return None


def record(slot: bytes, i: int, w: Where, last: int = 40) -> list[str]:
    st = state(slot)
    out: list[str] = []
    head = {
        "ok": "complete, checksum ok",
        "damaged": f"complete, but CHECKSUM MISMATCH (stored {u32(slot, O_SUM):#010x}, computed {checksum(slot):#010x}): damaged after the fault",
        "busy": "INCOMPLETE: the stub started on this CPU and did not finish; fields may be missing",
    }[st]
    info = u32(slot, O_INFO)
    ver, cpu, flags = info & 255, (info >> 8) & 255, info >> 16
    out.append(f"== slot {i}: {head}")
    if st == "busy" and ver != VERSION:
        out.append(f"   (the header was not written yet; reading the slot as CPU{i})")
        cpu, flags = i, 0
    elif ver != VERSION:
        out.append(f"   format version {ver}, this tool knows {VERSION}: not decoded")
        return out
    if cpu != i:
        out.append(f"   CPU field {cpu} differs from the slot number")
    nmi, sy = u32(slot, O_NMI), u32(slot, O_SYS)
    cause = bits(nmi, NMI_BITS) + (": " + bits(sy, SYS_BITS) if nmi & 4 else "")
    f0 = slot[O_FRAMES + 0x40 * min(cpu, 2) :][:0x40]
    plan = planned_reboot(nmi, u32(f0, 12))
    out.append(f"cause     {cause}   (NMIINTREG {nmi:#010x}, SYSERRREG {sy:#010x})")
    if plan:
        out.append(
            f"          PLANNED WATCHDOG REBOOT ({plan}), NOT a crash: the stock code sets the watchdog and spins here on purpose. "
            "The PC matches a spin listed in the #142 safety review, section 6 (analysis/guess, not camera-confirmed)."
        )
    hls = u32(slot, O_STATE) & 0xFFFF
    out.append(f"CPU       {cpu}")
    tag = u32(slot, O_BUILD)
    if w.version is None:
        bnote = ""
    elif tag == build_tag(w.version):
        bnote = f" = the spec's build ({w.version})"
    else:
        bnote = f": NOT the spec's build ({w.version}); addresses of our code may differ"
    out.append(f"build     tag {tag:#010x}{bnote}")
    out.append(f"task      {task_name(cpu, u32(slot, O_TID), hls)}   (TCB {u32(slot, O_TCB):#010x})")
    f = slot[O_FRAMES + 0x40 * min(cpu, 2) :][:0x40]
    pc = u32(f, 12)
    out.append(f"PC        {pc:#010x}  {w.describe(pc)}")
    psw = u32(f, 8) & 0xFFFF
    psw_flags = "".join(c for c, b in zip("ZNCV", (1, 2, 4, 8)) if psw & b) or "-"
    out.append(
        f"SP        {u32(f, 4):#010x}   PSW {psw:#06x} ({psw_flags}, IM {(psw >> 8) & 7}, IE {(psw >> 11) & 1})   "
        f"bus monitor word {u32(f, 16):#010x}"
    )
    out.append("registers " + "  ".join(f"{n} {u32(f, 0x20 + 4 * k):#010x}" for k, n in enumerate(("d0", "d1", "d2", "d3"))))
    out.append("          " + "  ".join(f"{n} {u32(f, 0x30 + 4 * k):#010x}" for k, n in enumerate(("a0", "a1", "a2", "a3"))))
    for k, n in enumerate(("a0", "a1", "a2", "a3")):
        v = u32(f, 0x30 + 4 * k)
        if IMAGE[0] <= v < IMAGE[1]:
            out.append(f"          {n} -> {w.describe(v)}")
    lt = u32(slot, O_LATER)
    if lt and plan:
        lpc = u32(slot, O_L_PC)
        if planned_reboot(u32(slot, O_L_NMI), lpc):
            out.append("          (the later entries below are planned reboots too)")
        else:
            out.append(
                "          WARNING: a LATER NMI entry that is not a listed planned reboot was counted after this planned one; "
                "it may be a REAL crash whose own record was not saved because the first record wins (see 'later' below)."
            )
    if lt:
        ln = u32(slot, O_L_NMI)
        out.append(
            f"later     {lt} more NMI entr{'y' if lt == 1 else 'ies'} on this CPU before the record was saved; "
            f"the last: {bits(ln, NMI_BITS)}"
            + (": " + bits(u32(slot, O_L_SYS), SYS_BITS) if ln & 4 else "")
            + f", PC {u32(slot, O_L_PC):#010x} {w.describe(u32(slot, O_L_PC))}"
        )
    out.append(f"flags     {flags:#04x}: " + (", ".join(n for b, n in FLAGS.items() if flags & b) or "none"))
    ad = [u32(slot, O_ADDEC + 4 * k) for k in range(4)]
    xc = u32(slot, O_XCODE)
    out.append(
        f"context   sections loaded {u32(slot, O_SECT):#x}   REC abort word {u32(slot, O_ABORT):#x}   "
        f"REC working block {u32(slot, O_RECBLK):#010x}   "
        f"window modes {[u32(slot, O_WMODE + 4 * k) for k in range(3)]}"
    )
    out.append(
        f"          address-decode error: ADDR {ad[0]:#010x}  R DATA {ad[1]:#010x}  "
        f"W DATA {ad[2]:#010x}  STATUS {ad[3]:#010x}   system-down code {xc:#x}"
        + (f" ({XCODE[xc]})" if xc in XCODE else "")
    )
    out.append(
        f"          E140 state block: handle {u32(slot, O_STATE) >> 16:#06x}, P {u32(slot, O_P):#010x}, "
        f"P_LOOKS_PTR {u32(slot, O_GPTR):#010x}; HLS_TID {hls}"
    )
    for c in range(NCPU):
        if c != cpu:
            g = slot[O_FRAMES + 0x40 * c :][:0x40]
            out.append(
                f"CPU{c} frame as CPU{cpu} read it (its last interrupt or NMI; may be stale): "
                f"PC {u32(g, 12):#010x} {w.describe(u32(g, 12))}, SP {u32(g, 4):#010x}, PSW {u32(g, 8) & 0xFFFF:#06x}"
            )
    if flags & F_STK:
        s = slot[O_STACK : O_STACK + STACK_LEN]
        out.append(
            f"stack     {STACK_LEN} B from SP; +0 is the NMI stub's return slot, +4 the PC. "
            "Words that are main-image addresses (return addresses, mostly):"
        )
        n = 0
        for k in range(2, STACK_LEN // 4):
            v = u32(s, 4 * k)
            if IMAGE[0] <= v < IMAGE[1] and n < 24:
                out.append(f"          +{4 * k:#05x}  {v:#010x}  {w.describe(v)}")
                n += 1
        if not n:
            out.append("          none")
    else:
        out.append("stack     not copied (SP unaligned or outside RAM)")
    for name, off, have in (("CPU0", O_RING0, True), ("CPU2", O_RINGN, bool(flags & F_RN))):
        if not have:
            continue
        tail, hd, n, ents, over = ring(slot[off : off + RING_LEN], last)
        out.append(
            f"history   {name} capture ring: {n} entries (tail {tail}, head {hd})"
            f"{', overflow ring ' + str(over) if over else ''}; "
            f"the last {len(ents)}, oldest first (task letter, stage, command):"
        )
        for k in range(0, len(ents), 4):
            row = "   ".join(
                f"{c} {st_v:3d} {cmd:#06x} {(LETTER.get(c, '?') + (' ' + STAGE_NOTE[c, st_v] if (c, st_v) in STAGE_NOTE else '')):<20}"
                for c, st_v, cmd in ents[k : k + 4]
            ).rstrip()
            out.append("          " + row)
    out.append("E140 state block P (first 128 B):")
    out += pstate_lines(slot[O_PSTATE : O_PSTATE + PSTATE_LEN], flags)
    return out


def decode(data: bytes, w: Where, last: int = 40) -> list[str]:
    out: list[str] = []
    if len(data) != FILE_LEN:
        out.append(f"size {len(data)} B, expected {FILE_LEN}: reading what is there")
    n = 0
    for i in range(NCPU):
        s = data[i * SLOT : (i + 1) * SLOT]
        if len(s) == SLOT and state(s):
            n += 1
            out += record(s, i, w, last) + [""]
    out.insert(0, f"{len(data)} B, {n} record{'' if n == 1 else 's'}" + ("" if n else ": no crash record in this file"))
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("file", type=Path, help="Path to EM10MOD/CRASH.BIN")
    ap.add_argument("--spec", type=Path, help="edits.json of the build on the camera (names Caduceus code & verifies build tag)")
    ap.add_argument("--atlas", type=Path, default=ROOT / "port/config/e140_atlas.json", help="E140 symbol atlas JSON")
    ap.add_argument("--last", type=int, default=40, help="History-ring entries to print (default 40)")
    args = ap.parse_args()
    print("\n".join(decode(args.file.read_bytes(), Where(args.atlas, args.spec), args.last)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
