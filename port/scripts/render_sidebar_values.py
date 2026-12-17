#!/usr/bin/env python3
"""Contact sheet of the 71 sidebar value icons (name card + value strip), from tmp/qa_sidebar/icons.json
(written by verify_art_atlas_emu.mjs with --border). Composite ids come from docs/art_sidebar_values.md section 4.
Composite = 0x8000 | strip << 9 | name id. emulator-only: composed from painted pixels, not by the camera's GPU.
Usage: render_sidebar_values.py [out_dir]  (default tmp/qa_sidebar_values)"""
from __future__ import annotations

import json, re, sys
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[2]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'tmp/qa_sidebar_values'
out.mkdir(parents=True, exist_ok=True)
icons = {d['key']: d for d in json.load(open(root / 'tmp/qa_sidebar/icons.json'))}

def img(key):
    d = icons[key]; w, h = d['w'], d['h']; b = bytes.fromhex(d['hex'])
    im = Image.new('RGBA', (w, h))
    px = im.load()
    for i in range(w * h):
        a, bl, g, r = b[4*i:4*i+4]  # LE word 0xRRGGBBAA
        px[i % w, i // w] = (r, g, bl, a)
    return im

doc = (root / 'port/docs/art_sidebar_values.md').read_text()
combos = []  # (label, composite)
names = ['Glow', 'Shadow Tint', 'Shadow Amount', 'Highlight Tint', 'Highlight Amount', 'Sharpness']
for line in doc.splitlines():
    m = re.match(r'\| (\w[\w ]*?) \(`0x[0-9a-f]+` / `0x[0-9a-f]+`\) \|(.*)\|$', line)
    if m and m.group(1) in names:
        for v, cell in enumerate(m.group(2).split('|')):
            for st, c in zip(('unsel', 'sel'), re.findall(r'0x[0-9a-f]+', cell)):
                combos.append((f'{m.group(1)} v{v} {st}', int(c, 16)))
m = re.search(r'Border \(name id `0x56`.*\n\n?(.*)', doc)
for v, c in re.findall(r'(\d+) -> `(0x[0-9a-f]+)`', doc[doc.index('Border (name id'):][:600]):
    combos.append((f'Border stored {v}', int(c, 16)))
assert len(combos) == 71, len(combos)

S = 3
cols = 11
cw, ch = 56 * S + 8, 48 * S + 22
sheet = Image.new('RGB', (cols * cw, ((len(combos) + cols - 1) // cols) * ch), (40, 40, 44))
dr = ImageDraw.Draw(sheet)
for n, (label, comp) in enumerate(combos):
    name, strip = comp & 0x1FF, 0xC0 + ((comp >> 9) & 63)
    tile = Image.new('RGBA', (56, 48), (0, 0, 0, 255))
    tile.alpha_composite(img(name))
    tile.alpha_composite(img(strip), (0, 24))  # strip over the lower half (origins at the lower left)
    tile = tile.resize((56 * S, 48 * S), Image.NEAREST).convert('RGB')
    x, y = (n % cols) * cw, (n // cols) * ch
    sheet.paste(tile, (x + 4, y))
    dr.text((x + 4, y + 48 * S + 2), f'{n} {label}'[:30], fill=(220, 220, 220))
    tile.save(out / f'{n:02d}_{label.replace(" ", "_")}.png')
sheet.save(out / 'contact_sheet.png')
print(f'{len(combos)} icons + contact_sheet.png in {out}')
