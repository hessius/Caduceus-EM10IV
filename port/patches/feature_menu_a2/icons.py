"""Page icons "A1" and "A2" for the Custom Menu's icon strip, drawn here: the firmware only has them for the open page
(bitmaps 4773 / 4774). Two for the pages that are not open, two for the page under the cursor. Then two for AF mode "Preset MF": "Pre" above a box with "MF",
small (live view, lists) and large (under the cursor). Placed by feature_small_target,
whose picture table serves bitmap ids of our own."""
from __future__ import annotations

W, H, SS = 42, 38, 4
RID0 = 0x7E14                  # after the four pictures of feature_small_target: A1, A2 not open; A1, A2 under the cursor
TOP, BOTTOM, THICK = 9.0, 29.0, 3.6
SHADE = (83, 105, 103, 100, 97, 91)                     # not open: fill from top to bottom, as the stock letters are shaded
GROUND, INK, EDGE, LINE_OUT, LINE_IN = 51, 16, 53, 79, 96   # under the cursor


def _strokes(digit: int) -> list[tuple[float, float, float, float]]:
    """Centre lines (x0, y0, x1, y1) of "A" and the digit."""
    t, b = TOP + 1.2, BOTTOM - 1.2
    out = [(10.6, b, 16.0, t), (21.4, b, 16.0, t), (12.6, 23.4, 19.4, 23.4)]
    if digit == 1:
        return out + [(29.2, t, 29.2, b), (29.2, t, 25.8, t + 3.2)]
    arc = [(25.4, 13.4), (26.4, 11.2), (28.4, 10.4), (30.6, 11.2), (31.6, 13.4), (31.2, 16.0), (29.6, 18.8), (25.6, b - 0.4)]
    return out + [(*p, *q) for p, q in zip(arc, arc[1:])] + [(25.6, b, 32.2, b)]


def _coverage(digit: int) -> list[list[float]]:
    lines = _strokes(digit)

    def ink(x: float, y: float) -> bool:
        if not TOP <= y <= BOTTOM:
            return False
        for x0, y0, x1, y1 in lines:
            dx, dy = x1 - x0, y1 - y0
            k = max(0.0, min(1.0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)))
            if (x - x0 - k * dx) ** 2 + (y - y0 - k * dy) ** 2 <= (THICK / 2) ** 2:
                return True
        return False
    return [[sum(ink(x + (i + 0.5) / SS, y + (j + 0.5) / SS) for i in range(SS) for j in range(SS)) / SS ** 2
             for x in range(W)] for y in range(H)]


def pictures() -> list[list[list[int]]]:
    out = []
    glyphs = [_coverage(d) for d in (1, 2)]
    for g in glyphs:
        out.append([[SHADE[min(len(SHADE) - 1, max(0, int((y - TOP) * len(SHADE) / (BOTTOM - TOP))))] if c >= 0.45 else 0
                     for c in row] for y, row in enumerate(g)])
    for g in glyphs:
        rows = []
        for y, row in enumerate(g):
            line = []
            for x, c in enumerate(row):
                a, b = min(x, W - 1 - x), min(y, H - 1 - y)
                ring = min(a, b) if a + b >= 6 else a + b - 4      # cut corners
                line.append(0 if ring < 0 else LINE_OUT if ring == 0 else LINE_IN if ring == 1 else
                            INK if c >= 0.5 else EDGE if c >= 0.15 else GROUND)
            rows.append(line)
        out.append(rows)
    return out + [preset_mf(False), preset_mf(True), preset_mf_panel()]


# "Preset MF", in the coordinates of the small picture (50 x 38); the large one is 1.27 times that in 64 x 48.
PRE_RID = RID0 + 4             # small, large
_PRE = [((14.2, 4.9), (14.2, 15.2)), ((14.2, 4.9), (18.6, 4.9), (20.3, 6.2), (20.3, 8.9), (18.6, 10.3), (14.2, 10.3)),
        ((25.0, 8.6), (25.0, 15.2)), ((25.0, 10.4), (26.4, 8.9), (28.6, 8.7)),
        ((32.2, 11.9), (37.6, 11.9), (37.4, 10.0), (36.2, 8.7), (34.6, 8.4), (32.9, 8.9), (31.8, 10.4), (31.7, 12.6), (32.6, 14.4), (34.4, 15.2), (37.3, 14.7))]
_MF = [((15.4, 32.0), (16.4, 22.0), (20.4, 29.6), (24.4, 22.0), (25.4, 32.0)), ((30.2, 22.0), (30.2, 32.0)), ((30.2, 22.2), (36.0, 22.2)), ((30.2, 26.9), (35.2, 26.9))]
_BOX = (7.0, 19.0, 43.0, 35.0)


def _near(lines, x: float, y: float) -> float:
    best = 99.0
    for line in lines:
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            dx, dy = x1 - x0, y1 - y0
            k = max(0.0, min(1.0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)))
            best = min(best, ((x - x0 - k * dx) ** 2 + (y - y0 - k * dy) ** 2) ** 0.5)
    return best


def preset_mf(large: bool) -> list[list[int]]:
    w, h, k = (64, 48, 1.27) if large else (50, 38, 1.0)
    out = []
    for py in range(h):
        row = []
        for px in range(w):
            ink, x, y = 0, (px + 0.5) / k, (py + 0.5) / k
            for i in range(SS):
                for j in range(SS):
                    a, b = (px + (i + 0.5) / SS) / k, (py + (j + 0.5) / SS) / k
                    box = _BOX[0] <= a <= _BOX[2] and _BOX[1] <= b <= _BOX[3]
                    ink += _near(_MF, a, b) > 1.35 if box else _near(_PRE, a, b) <= 1.45
            ink /= SS ** 2
            away = min(_near(_PRE, x, y) - 1.45, max(_BOX[0] - x, x - _BOX[2], _BOX[1] - y, y - _BOX[3]))   # from the white parts
            if ink >= 0.75:
                row.append((114 - min(5, int(y / 3)) if y < 18 else 92 if y < 25 else 101 if y < 30 else 103) if large else 4)
            elif ink >= 0.3:
                row.append((90 if ink >= 0.5 else 45) if large else 6)
            else:
                row.append(16 if away <= 1.4 else 17 if away <= 2.0 else 18 if away <= 2.6 else 0)
        out.append(row)
    return out


# "Pre MF" for the Super Control Panel's AF mode tile: 86 x 31 and the main theme colour of its stock pictures (5944 .. 5948).
PANEL_RID = PRE_RID + 2
_PANEL = [((3.5, 26.0), (3.5, 5.5), (9.0, 5.5), (12.5, 6.6), (13.8, 9.0), (13.8, 11.6), (12.5, 14.2), (9.0, 15.4), (3.5, 15.4)),
          ((20.5, 11.8), (20.5, 26.0)), ((20.5, 15.6), (22.4, 12.7), (25.8, 11.9)),
          ((29.6, 18.6), (39.0, 18.6), (38.6, 15.2), (36.8, 12.7), (34.2, 11.9), (31.4, 12.9), (29.6, 15.8), (29.4, 19.4), (30.2, 22.8), (32.4, 25.0),
           (35.0, 25.6), (38.4, 24.8)),
          ((48.0, 26.0), (49.4, 5.8), (57.0, 23.6), (64.6, 5.8), (66.0, 26.0)), ((73.5, 26.0), (73.5, 5.5), (83.0, 5.5)), ((73.5, 15.4), (82.0, 15.4))]


def preset_mf_panel() -> list[list[int]]:
    out = []
    for y in range(31):
        row = []
        for x in range(86):
            ink = sum(4.6 <= y + (j + 0.5) / SS <= 27.0 and _near(_PANEL, x + (i + 0.5) / SS, y + (j + 0.5) / SS) <= 1.45
                      for i in range(SS) for j in range(SS)) / SS ** 2
            row.append(0x16 if ink >= 0.5 else 0)        # no softened edges: 189 B less, and the Sec 1 window is nearly full
        out.append(row)
    return out
