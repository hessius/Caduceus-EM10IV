"""Olympus ORF files for the colour test: read a real one, write one with our own pixels in it. Needs numpy.

The compressed 12-bit pixel format is the one dcraw's olympus_load_raw reads; the encoder follows EPM2Mod's orfcodec.py
(cfu288/EPM2Mod, MIT). Each row is coded on its own, so all rows are coded side by side here and no compiler is needed.
Checked on a real E-M10 IV file: decode + encode gives the same file back.
"""
from __future__ import annotations

import io
import struct
from dataclasses import dataclass

import numpy as np

SIZES = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 8: 2, 9: 4, 10: 8, 13: 4}


class OrfError(Exception):
    pass


def ifd(d: bytes, off: int, base: int = 0) -> dict[int, tuple[int, int, int, int]]:
    """tag -> (type, count, file offset of the value, byte size)."""
    out = {}
    for i in range(struct.unpack_from("<H", d, off)[0]):
        e = off + 2 + 12 * i
        tag, typ, cnt, val = struct.unpack_from("<HHII", d, e)
        size = SIZES.get(typ, 1) * cnt
        out[tag] = (typ, cnt, e + 8 if size <= 4 else val + base, size)
    return out


@dataclass
class Orf:
    data: bytes
    width: int
    height: int
    strip: int                      # file offset of the pixels
    strip_len: int
    strip_len_at: int               # file offset of the StripByteCounts value
    wb: np.ndarray                  # R, G, B gain
    matrix: np.ndarray              # 3 x 3, rows sum to 1
    black: float
    crop: tuple[int, int, int, int]  # left, top, width, height of the JPEG in the raw picture
    preview: tuple[int, int]        # file offset and length of the embedded JPEG
    private: list[tuple[int, int]]  # offset, length of owner texts and serial numbers


def parse(d: bytes) -> Orf:
    if d[:4] not in (b"IIRO", b"IIRS", b"IIUS"):
        raise OrfError("not an Olympus ORF file")
    u32 = lambda o: struct.unpack_from("<I", d, o)[0]
    main = ifd(d, u32(4))
    if not d[main[0x110][2]:].startswith(b"E-M10MarkIV"):
        raise OrfError("the donor RAW is not from an E-M10 Mark IV")
    exif = ifd(d, u32(main[0x8769][2]))
    note = exif[0x927C][2]
    if d[note:note + 10] != b"OLYMPUS\0II":
        raise OrfError("unknown maker note")
    mk = ifd(d, note + 12, note)
    sub = lambda t: ifd(d, u32(mk[t][2]) + note, note)
    eq, cam, img = sub(0x2010), sub(0x2020), sub(0x2040)
    arr = lambda e, f: np.array(struct.unpack_from(f"<{e[1]}{f}", d, e[2]), float)
    rb = arr(img[0x100], "H")
    val = lambda e: struct.unpack_from("<H" if e[0] == 3 else "<I", d, e[2])[0]
    private = [main[t][2:] for t in (0x10E, 0x13B, 0x8298) if t in main]
    private += [exif[t][2:] for t in (0x9286,) if t in exif] + [eq[t][2:] for t in (0x101, 0x102, 0x202) if t in eq]
    strip, n = u32(main[0x111][2]), u32(main[0x117][2])
    if strip + n != len(d):
        raise OrfError("the pixels are not at the end of the file (a High Res RAW?)")
    return Orf(d, u32(main[0x100][2]), u32(main[0x101][2]), strip, n, main[0x117][2],
               np.array([rb[0] / 256, 1.0, rb[1] / 256]), arr(img[0x200], "h").reshape(3, 3) / 256,
               float(arr(img[0x600], "H").mean()), tuple(val(img[t]) for t in (0x612, 0x613, 0x614, 0x615)),
               (u32(cam[0x101][2]) + note, u32(cam[0x102][2])), private)


def _nbits(c0: np.ndarray, i: np.ndarray) -> np.ndarray:
    """Smallest n >= 2 + i with (c0 & 0xffff) >> (n + i) == 0."""
    length = np.frexp((c0 & 0xFFFF).astype(float))[1]        # bit length
    return np.maximum(2 + i, length - i)


def _predict(img: np.ndarray, col: int) -> np.ndarray:
    """The prediction of a whole column (from the same colour, two pixels left and up)."""
    h = img.shape[0]
    n = np.zeros(h, np.int64)
    n[2:] = img[:-2, col]
    if col < 2:
        return n
    w = img[:, col - 2].astype(np.int64)
    nw = np.zeros(h, np.int64)
    nw[2:] = img[:-2, col - 2]
    between = ((w < nw) & (nw < n)) | ((n < nw) & (nw < w))
    far = (np.abs(w - nw) > 32) | (np.abs(n - nw) > 32)
    out = np.where(between, np.where(far, w + n - nw, (w + n) >> 1), np.where(np.abs(w - nw) > np.abs(n - nw), w, n))
    out[:2] = w[:2]
    return out


def encode(img: np.ndarray, head: bytes = b"\0" * 7) -> bytes:
    """The pixel strip of a 12-bit picture: 7 header bytes, then one bit stream."""
    h, w = img.shape
    code = np.zeros((h, w), np.uint64)
    size = np.zeros((h, w), np.uint8)
    carry = np.zeros((2, 3, h), np.int64)
    for col in range(w):
        c = carry[col & 1]
        nb = _nbits(c[0], np.where(c[2] < 3, 2, 0))
        total = img[:, col] - _predict(img, col)
        low, diff = total & 3, total >> 2
        x = diff - c[1]
        neg = x < 0
        c0 = np.where(neg, -x - 1, x)
        high = c0 >> nb
        short = high < 12
        # 3 bits sign + low, then "high" zeros and a one (or 12 zeros and the value), then nb bits
        mid = np.where(short, 1, (high << 1) | 1)            # the camera sets the unused last bit
        mid_n = np.where(short, high + 1, 28 - nb)
        v = ((((neg * 4) | low) << mid_n | mid) << nb) | (c0 & ((1 << nb) - 1))
        code[:, col], size[:, col] = v, 3 + mid_n + nb
        c[0] = c0
        c[1] = (diff * 3 + c[1]) >> 5
        c[2] = np.where(c0 > 16, 0, c[2] + 1)
    out, rest = [], np.zeros(0, np.uint8)
    shifts = np.arange(39, -1, -1, dtype=np.uint64)
    for r in range(0, h, 32):
        cc, ss = code[r:r + 32].ravel(), size[r:r + 32].ravel()
        bits = ((cc[:, None] >> shifts) & np.uint64(1)).astype(np.uint8)
        bits = np.concatenate([rest, bits[shifts.astype(int)[None, :] < ss[:, None]]])
        whole = len(bits) & ~7
        out.append(np.packbits(bits[:whole]).tobytes())
        rest = bits[whole:]
    return head[:7] + b"".join(out) + np.packbits(np.pad(rest, (0, -len(rest) % 8), constant_values=1)).tobytes()


def decode(data: bytes, h: int, w: int) -> np.ndarray:
    """Slow plain decoder (minutes for a whole picture): only for the tests, on small pictures."""
    pos = 56
    big = int.from_bytes(data, "big")
    total = len(data) * 8

    def bits(n: int) -> int:
        nonlocal pos
        pos += n
        return (big >> (total - pos)) & ((1 << n) - 1)

    img = np.zeros((h, w), np.int64)
    for r in range(h):
        carry = [[0, 0, 0], [0, 0, 0]]
        for col in range(w):
            c = carry[col & 1]
            i = 2 if c[2] < 3 else 0
            nb = 2 + i
            while (c[0] & 0xFFFF) >> (nb + i):
                nb += 1
            s3 = bits(3)
            high = 0
            while high < 12 and not bits(1):
                high += 1
            if high == 12:
                high = bits(16 - nb) >> 1
            c[0] = (high << nb) | bits(nb)
            diff = (c[0] ^ (-1 if s3 & 4 else 0)) + c[1]
            c[1] = (diff * 3 + c[1]) >> 5
            c[2] = 0 if c[0] > 16 else c[2] + 1
            W, N, NW = (int(img[r, col - 2]) if col > 1 else 0, int(img[r - 2, col]) if r > 1 else 0,
                        int(img[r - 2, col - 2]) if r > 1 and col > 1 else 0)
            if col < 2 or r < 2:
                p = W if col > 1 else N
            elif W < NW < N or N < NW < W:
                p = W + N - NW if abs(W - NW) > 32 or abs(N - NW) > 32 else (W + N) >> 1
            else:
                p = W if abs(W - NW) > abs(N - NW) else N
            img[r, col] = p + ((diff << 2) | (s3 & 3))
    return img


def build(donor: Orf, img: np.ndarray, preview: np.ndarray) -> bytes:
    """The donor's file with our pixels and preview picture, and without its owner texts and serial numbers."""
    from PIL import Image

    if img.shape != (donor.height, donor.width):
        raise OrfError("wrong picture size")
    head = bytearray(donor.data[:donor.strip])
    for off, n in donor.private:
        head[off:off + n] = bytes(n)
    off, n = donor.preview
    for q in (90, 75, 60, 40, 20):
        b = io.BytesIO()
        Image.fromarray(preview).resize((3200, 2400), Image.NEAREST).save(b, "JPEG", quality=q, subsampling=1)
        if len(b.getvalue()) <= n:
            break
    else:
        raise OrfError("the preview picture does not fit")
    head[off:off + n] = b.getvalue().ljust(n, b"\0")
    strip = encode(img, donor.data[donor.strip:donor.strip + 7])
    struct.pack_into("<I", head, donor.strip_len_at, len(strip))
    return bytes(head) + strip
