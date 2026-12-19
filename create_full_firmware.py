#!/usr/bin/env python3
"""Create full 111 MB firmware image from stock + patch using build script's OE functions."""

import argparse
import sys
import struct
import hashlib
import numpy as np
from pathlib import Path

# OE encoding from build script
PERM = np.array([1, 3, 0, 2, 6, 4, 7, 5, 11, 10, 9, 8, 13, 14, 12, 15], dtype=np.uint8)
INV = np.argsort(PERM)

def oe_decode(enc: bytes) -> bytes:
    a = np.frombuffer(enc, dtype=np.uint8).reshape(-1, 16)
    return (a[:, PERM] ^ 0xFF).tobytes()

def oe_encode(dec: bytes) -> bytes:
    a = np.frombuffer(dec, dtype=np.uint8).reshape(-1, 16) ^ 0xFF
    return a[:, INV].tobytes()

def wordsum(b: bytes) -> int:
    return int(np.frombuffer(b, dtype="<u4").sum(dtype=np.uint64)) & 0xFFFFFFFF

def oe_parse(data: bytes):
    comps, pos = [], 0
    while pos < len(data):
        hdr = data[pos : pos + 32]
        if len(hdr) < 32 or hdr[:2] != b"OE":
            raise ValueError(f"bad OE header at {pos:#x}: {hdr[:4]!r}")
        addr, length = struct.unpack_from("<II", hdr, 8)
        build, kind = struct.unpack_from("<H2xH", hdr, 16)
        if length % 16 or pos + 64 + length > len(data):
            raise ValueError(f"bad OE component length {length:#x} at {pos:#x}")
        enc = data[pos + 32 : pos + 32 + length]
        trl = data[pos + 32 + length : pos + 64 + length]
        if trl[:28] != hdr[:28]:
            raise ValueError(f"OE header/trailer mismatch at {pos:#x}")
        dec = oe_decode(enc)
        ok = (wordsum(hdr) + wordsum(dec) + wordsum(trl)) & 0xFFFFFFFF == 0
        if not ok:
            raise ValueError(f"OE checksum failed at {pos:#x} kind={kind:#x}")
        comps.append(
            dict(offset=pos, addr=addr, length=length, build=build, kind=kind,
                 hdr=hdr, trl=trl, dec=dec)
        )
        pos += 64 + length
    if pos != len(data):
        raise ValueError(f"trailing bytes after OE parse: {pos} != {len(data)}")
    return comps

def oe_build_component(hdr: bytes, dec: bytes, trl: bytes) -> bytes:
    csum = (-(wordsum(hdr) + wordsum(dec) + wordsum(trl[:28]))) & 0xFFFFFFFF
    new_trl = trl[:28] + struct.pack("<I", csum)
    enc = oe_encode(dec)
    blob = hdr + enc + new_trl
    if (wordsum(hdr) + wordsum(dec) + wordsum(new_trl)) & 0xFFFFFFFF != 0:
        raise AssertionError("OE checksum recompute failed")
    return blob

def main():
    base = Path('/Users/jbierling/.cline/data/workspaces/chat/Caduceus-EM10IV')
    ap = argparse.ArgumentParser(description='Merge patched OE 0x100 component with stock 111 MB firmware.')
    ap.add_argument('--patch', type=Path, default=base / 'dist' / 'DCOLYMP' / 'E1409999.BIN',
                    help='Path to patched E1409999.BIN')
    ap.add_argument('--out', type=Path, default=base / 'dist' / 'E140_full_firmware_111MB.BIN',
                    help='Output path for merged 111 MB firmware')
    args = ap.parse_args()

    stock_path = base / 'firmware' / 'stock' / 'OLY_E_140_1100_0000_0000.BIN'
    patch_path = args.patch
    output_path = args.out
    
    print('Loading stock firmware...')
    stock_data = stock_path.read_bytes()
    stock_comps = oe_parse(stock_data)
    print(f'Stock: {len(stock_comps)} components')
    
    print(f'Loading patch firmware ({patch_path})...')
    patch_data = patch_path.read_bytes()
    patch_comps = oe_parse(patch_data)
    print(f'Patch: {len(patch_comps)} components')
    
    print()
    print('Stock components:')
    for c in stock_comps:
        print(f'  kind=0x{c["kind"]:03x} addr=0x{c["addr"]:08x} len={c["length"]:,} build={c["build"]} offset=0x{c["offset"]:x}')
    
    print()
    print('Patch components:')
    for c in patch_comps:
        print(f'  kind=0x{c["kind"]:03x} addr=0x{c["addr"]:08x} len={c["length"]:,} build={c["build"]}')
    
    # Build full firmware: replace patched components in stock
    output_comps = []
    for stock_c in stock_comps:
        patched = None
        for patch_c in patch_comps:
            if patch_c['kind'] == stock_c['kind']:
                patched = patch_c
                break
        
        if patched:
            print(f'Using PATCHED component 0x{patched["kind"]:03x} (was {stock_c["length"]:,} bytes, now {patched["length"]:,})')
            output_comps.append(patched)
        else:
            print(f'Using STOCK component 0x{stock_c["kind"]:03x}')
            output_comps.append(stock_c)
    
    print()
    print(f'Building full firmware with {len(output_comps)} components:')
    for c in output_comps:
        print(f'  kind=0x{c["kind"]:03x} addr=0x{c["addr"]:08x} len={c["length"]:,} build={c["build"]}')
    
    # Write full firmware
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, 'wb') as f:
        for c in output_comps:
            f.write(oe_build_component(c['hdr'], c['dec'], c['trl']))
    
    output_size = output_path.stat().st_size
    expected_size = stock_path.stat().st_size
    print(f'\nOutput size: {output_size:,} bytes ({output_size/1024/1024:.1f} MB)')
    print(f'Expected: ~{expected_size:,} bytes ({expected_size/1024/1024:.1f} MB)')
    
    sha256 = hashlib.sha256(output_path.read_bytes()).hexdigest()
    print(f'SHA-256: {sha256}')
    
    # Write SHA256SUMS_FULL.txt next to output
    sums_path = output_path.parent / 'SHA256SUMS_FULL.txt'
    with open(sums_path, 'w') as f:
        f.write(f'{sha256}  {output_path.name}\n')
    print(f'Wrote {sums_path}')
    
    print(f'\nFull firmware written to: {output_path}')
    return 0

if __name__ == '__main__':
    sys.exit(main())