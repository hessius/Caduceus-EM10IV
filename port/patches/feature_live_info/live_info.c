/* feature_live_info - focus distance, depth of field and a focus meter in live view (E140 v1.1). port/docs/live_info.md.
 *
 * No task and no memory of its own beyond one small block: the camera's live view model asks li_tick several times a second,
 * feature_border's picture item (the one with the Lens Corr. sign) is drawn again when the tag changes, and li_paint draws the
 * text as rectangles. Everything is read only; the switch is a byte of the camera's settings.
 *
 * The meter shows the sharpness numbers the camera's autofocus works out: li_scan runs after each picture it has evaluated.
 *
 * Depth of field, distance text, the outlier filter and the meter's scale are after fovea by Leander Kuehnel and Josef Gajdusek (MIT,
 * LICENSE.fovea): sdk/projects/main/main_dof.c, main_fmt.c, main_fmeter.c, feat_focus_filter.c.
 * Compiled by regen.sh to live_info.gen.s. MN103 base ISA only. */

typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
#define bool _Bool
#define true 1
#define false 0

/* glue.s */
extern u32 li_prop(u32 id, u32 index);
extern u32 li_lens(void);			/* the lens record, 0 without a lens */
extern u32 li_focal(void);			/* mm */
extern u32 li_time(void);			/* microseconds, 30 bits */
extern void li_af_start(u32 order);		/* the autofocus's own start and stop of an order, in its task only */
extern void li_af_stop(u32 how);
extern u32 li_af_magnified(void);
extern void li_af_send(u32 message, u32 param);	/* to the autofocus's task, does not wait */
extern void li_rect(void *gc, const u16 *r, u32 color);

#define KEY_SWITCH 0xF5F1u			/* the camera's settings array; index 18: feature_btn_fn's button switches it */
#define IDX_SWITCH 18u
#define PROP_INFO 0x8321u			/* information screen, 0 = picture only */
#define PROP_AV 0xA03Au				/* aperture of the photo, APEX x 256 */
#define PROP_AREA 0x84D1u			/* AF area, 2 = all points */
#define PROP_POINT 0x88B2u			/* the AF point, 11 a row */
#define LENS_DISTANCE 12u			/* in the lens record: mm, 0xFFFFFFFF = infinity */
#define OBJ_TAG 1820u				/* live view model: the tag of the picture item */
#define TAG_ONLY 0xB007u			/* no border, no sign */
#define TAG_FLIP 0x0400u			/* changes with every new text, so that it is drawn again */
#define COC_UM 15u				/* circle of confusion, 0.015 mm */

#define NONE 0u
#define INF 0xFFFFFFFFu

/* patch.py keeps 64 bytes, the last 16 for a message (cleared by the camera at every start) */
struct state {
	u32 dist;				/* mm, on the screen; NONE: nothing */
	u32 depth;				/* mm, NONE: nothing */
	u32 pending;				/* a jump seen once */
	u8 flip;
	u8 bar;					/* meter: 1 = on the screen */
	u8 lit, peak;				/* cells lit, number of the yellow cell or 0 */
	u32 value;				/* last sharpness number */
	u32 fresh_at, hold_at;			/* when it changed; when `hold` was reached */
	u8 hold;				/* most cells lit lately */
	/* written by li_scan, in the autofocus's own task */
	u8 pics;				/* counts the pictures */
	u8 single;				/* the last picture was one of an S-AF run */
	u8 grid;				/* columns << 4 | rows, 4 bits each */
	u32 now, best;				/* level of the last picture, the highest of this S-AF run */
	u32 pic_at;
	u8 point;				/* AF point, 255 = all; written by li_tick */
	u8 seen;				/* li_tick: pics at the last look */
	u8 mf;					/* 1 = measuring in manual focus, started by this module (the autofocus's task) */
	u8 ask;					/* li_tick: requests so far << 4 | looks to wait until the next */
};
_Static_assert(sizeof(struct state) <= 48, "the message follows");
extern volatile struct state LI;

/* ---- depth of field ---- */

/* 2^(j / 16) in Q16, j = 0..16 */
static const u32 exp2_tab[17] = {
	65536, 68438, 71468, 74632, 77936, 81386, 84990, 88752, 92682,
	96785, 101070, 105545, 110218, 115098, 120194, 125515, 131072,
};

/* a * b / d rounded half-up, d > 0; INF if the quotient does not fit 32 bits */
static u32 muldiv(u32 a, u32 b, u32 d)
{
	u32 al = a & 0xFFFF, ah = a >> 16, bl = b & 0xFFFF, bh = b >> 16;
	u32 ll = al * bl, lh = al * bh, hl = ah * bl;
	u32 mid = (ll >> 16) + (lh & 0xFFFF) + (hl & 0xFFFF);
	u32 lo = (ll & 0xFFFF) | mid << 16;
	u32 hi = ah * bh + (lh >> 16) + (hl >> 16) + (mid >> 16);
	u32 q = 0;

	lo += d / 2;
	if (lo < d / 2)
		hi++;
	if (hi >= d)
		return INF;
	for (u32 i = 32; i; i--) {
		u32 carry = hi >> 31;

		hi = hi << 1 | lo >> 31;
		lo <<= 1;
		q <<= 1;
		if (carry || hi >= d) {
			hi -= d;
			q |= 1;
		}
	}
	return q;
}

/* far - near limit in mm for the focus distance s, the focal length f (mm) and the aperture; NONE without a sane input.
 * H = f^2 / (N c); near = s H / (H + s - f), far = s H / (H - s + f), infinite once s - f >= H (as ExifTool's Composite:DOF) */
__attribute__((noinline)) static u32 depth_of_field(u32 s, u32 f, u32 av)
{
	u32 j, n1000, hyper, x, near, far;

	if (f < 1 || f > 1000 || s <= f || av < 1 || av > 16 * 256)
		return NONE;
	j = av >> 5 & 15;
	n1000 = exp2_tab[j] + ((exp2_tab[j + 1] - exp2_tab[j]) * (av & 31) + 16) / 32;
	n1000 = (1000 * n1000 + (1u << (15 - (av >> 9)))) >> (16 - (av >> 9));
	hyper = muldiv(f * f, 1000000, n1000 * COC_UM);
	x = s - f;
	if (x >= hyper)				/* also s = INF */
		return INF;
	near = muldiv(s, hyper, hyper + x);
	far = muldiv(s, hyper, hyper - x);
	if (far == INF)
		return INF;
	return far > near ? far - near : 1;
}

/* ---- a distance as text: "35mm", "25.0cm", "1.40m", "12.3m", "450m", "1.25km", "~" (drawn as infinity) ---- */

/* by the decimal exponent of the last digit shown, in mm: unit, digits after the point (15: one zero more) */
static const u8 units[8] = { 0x01, 0x12, 0x11, 0x10, 0x22, 0x21, 0x20, 0x2F };

static char *distance_text(char *p, u32 mm)
{
	u32 step = 1, q, e = 0, dec;

	if (mm == INF) {
		*p++ = '~';
		return p;
	}
	if (mm < 100) {
		if (mm >= 10)
			*p++ = '0' + mm / 10;
		*p++ = '0' + mm % 10;
		*p++ = 'm';
		*p++ = 'm';
		return p;
	}
	while (mm / step >= 1000) {
		step *= 10;
		e++;
	}
	q = mm / step;
	if (2 * (mm % step) >= step && ++q == 1000) {
		q = 100;
		e++;
	}
	dec = units[e] & 15;
	*p++ = '0' + q / 100;
	if (dec == 2)
		*p++ = '.';
	*p++ = '0' + q / 10 % 10;
	if (dec == 1)
		*p++ = '.';
	*p++ = '0' + q % 10;
	if (dec == 15)
		*p++ = '0';
	if (units[e] >> 4 != 1)
		*p++ = units[e] >> 4 ? 'k' : 'c';
	*p++ = 'm';
	return p;
}

/* ---- the numbers ---- */

static u32 focus_read(void)
{
	u32 lens = li_lens();

	return lens ? *(volatile u32 *)(lens + LENS_DISTANCE) : NONE;
}

/* The lens code stores a raw value first and five times that a few instructions later: a jump by five or more counts only when
 * the next tick reads it again. */
static u32 focus_filter(u32 v)
{
	u32 from = LI.dist;

	if (from != NONE && v != NONE && v != from && v != LI.pending && (v / 5 >= from || from / 5 >= v)) {
		LI.pending = v;
		return from;
	}
	LI.pending = NONE;
	return v;
}

/* ---- the focus meter ---- */

/* The autofocus's own record (getter 0x606bacef): alive while the first word is the mark; +4 its order, first halfword 0x1100 =
 * S-AF after a half-press. From +44 its copy of the numbers of up to 12 x 12 areas for three filters, 544 bytes each, row after
 * row (written by 0x60688f56); the third shows sharpness best. */
#define AF_RECORD (*(volatile u32 *)0x622C3ECCu)
#define AF_MARK 0xDEADBEEFu
#define AF_NUMBERS (44u + 2u * 544u)
#define AF_COUNT 136u				/* of one filter; a 12 x 12 picture's last ones are overwritten by the next block */
#define AF_SINGLE 0x1100u
#define AF_LIVE 0x1700u				/* live view, nothing pressed */
#define AF_MOVIE 0x1400u
#define AF_COLS (*(volatile u16 *)0xA2786D78u)	/* of the picture just evaluated (0x60688e13) */
#define AF_ROWS (*(volatile u16 *)0xA2786D7Au)
#define AF_MODE (*(volatile u32 *)0x622BFFC8u)	/* how the areas lie, u16: 6 columns, 7 rows, 9 and 10 size of an area */
#define POINTS 121u
#define ALL 255u
#define CELLS 10u
/* ten cells from log2 16.9, one at 11.3: a sharp subject reached 17.0 to 17.8 on the camera, a blurred one 11.4 to 12.2 */
#define LEVEL_LOW (11u * 256u)
#define LEVEL_SPAN 1600u
/* Every focusing order (S-AF 0x1100, C-AF 0x1200 and, once it follows, 0x1202, others) reads lower than live view on the same subject (the E-M10 II: 1.5): on the camera 3 or 4 cells, log2 12.6
 * to 13.8, where live view gave ten, 16.9 and up. */
#define RUN_OFFSET 1152u			/* 4.5 */
#define PEAK_US 1500000u			/* the yellow cell stays this long */
#define HOLD_US 3000000u			/* the bar stays this long after the last new number */
#define LOCK_US 20000000u			/* and this long after an S-AF run: half-pressed, nothing is measured */
#define RUN_US 400000u				/* a longer pause ends an S-AF run */
#define DONE_US 150000u				/* no picture for this long: the run is over, the lens is at its best place */

static bool dram(u32 p)
{
	return p - 0x60000000u < 0x60000000u && !(p & 3);
}

static u32 since(u32 now, u32 then)
{
	return now - then & 0x3FFFFFFFu;
}

/* log2 in 1/256 units, the fraction linear */
static u32 level(u32 v)
{
	u32 e = 0;

	for (u32 x = v; x > 1; x >>= 1)
		e++;
	return e * 256 + ((e >= 8 ? v >> (e - 8) : v << (8 - e)) & 255);
}

/* The level of the AF point, or the largest with all points. The camera measures 11 x 11 areas, one a point, or 12 x 12 that
 * meet in the points, or few around the point (then the largest counts). Scaled to the area size of the usual 11 x 11. */
static u32 sharpness(const volatile u32 *p)
{
	u32 cols = AF_COLS, rows = AF_ROWS, all = cols * rows, at = LI.point, v = 0, n, size;
	const volatile u16 *mode = (const volatile u16 *)AF_MODE;

	if (at < POINTS && cols == rows && (cols == 11 || cols == 12)) {
		if (cols == 12)
			at += at / 11;
		for (n = 0; n < (cols == 12 ? 4 : 1); n++) {
			u32 i = at + (n & 1) + (n & 2 ? 12 : 0);

			if (i < AF_COUNT && p[i] > v)
				v = p[i];
		}
	} else {
		if (all > AF_COUNT)
			all = AF_COUNT;
		for (n = 0; n < all; n++)
			if (p[n] > v)
				v = p[n];
	}
	if (!v)
		return 0;
	v = level(v) + level(189 * 132);
	if (dram((u32)mode) && mode[6] == cols && mode[7] == rows && (size = (u32)mode[9] * mode[10]) != 0)
		size = level(size);
	else
		size = level(189 * 132);
	return v > size ? v - size : 0;
}

/* After each picture the autofocus has evaluated, in its task (hook at 0x606884a6): only reads, and keeps the result. */
__attribute__((section(".text.li_scan"))) void li_scan(void)
{
	u32 rec = AF_RECORD, order, now, l, kind;
	bool single;

	if (!dram(rec) || *(volatile u32 *)rec != AF_MARK)
		return;
	order = *(volatile u32 *)(rec + 4);
	kind = dram(order) ? *(volatile u16 *)order : 0;
	single = kind == AF_SINGLE;
	l = sharpness((const volatile u32 *)(rec + AF_NUMBERS));
	if (l && kind != AF_LIVE && kind != AF_MOVIE)
		l += RUN_OFFSET;
	now = li_time();
	if (!single || !LI.single || since(now, LI.pic_at) > RUN_US || l > LI.best)
		LI.best = l;
	LI.now = l;
	LI.single = single;
	LI.grid = AF_COLS << 4 | (AF_ROWS & 15);
	LI.pic_at = now;
	LI.pics++;
}

/* ---- measuring in manual focus ---- */

/* With S-AF and C-AF the autofocus measures in live view before any press (order 0x1700, the lens stays where it is); with MF
 * it does not. li_tick asks for the same order with a message whose stock handler only writes a log line; every other message
 * ends it first, as the handlers for S-AF do, so that the camera's own steps in MF find nothing running. */
#define AF_STATE (*(volatile u32 *)0xA2786FC0u)
#define ST_MODE 6u				/* 0 S-AF, 1 MF, 2 C-AF */
#define ST_MOVIE 8u
#define ST_STEP 13u				/* 1 = live view, nothing pressed */
#define ST_LV 17u				/* 1 = live view runs */
#define ST_ORDER 24u				/* u16, 0 = none */
#define ST_FIXED 168u				/* 1 = live view without measuring */
#define ORDER_LV AF_LIVE
#define MSG_LOG 0x903u				/* z_af_test */
#define MSG_RING 0x802u
#define MSG_RING_LOCK 0x1102u
#define ASK_WAIT 10u				/* looks, about 1.5 s */
#define ASK_MOST 4u				/* requests without a picture */

static u32 order_of(u32 st)
{
	return *(volatile u16 *)(st + ST_ORDER);
}

static bool idle_mf(const volatile u8 *st)
{
	return st[ST_MODE] == 1 && st[ST_MOVIE] == 0 && st[ST_STEP] == 1 && st[ST_LV] == 1 && st[ST_FIXED] != 1;
}

/* before and after each message of the autofocus's task (hooks at 0x606bba69 and 0x606bbf3f) */
__attribute__((section(".text.li_before"))) void li_before(u32 message)
{
	u32 st = AF_STATE;

	if (!LI.mf || message == MSG_RING || message == MSG_RING_LOCK)
		return;
	if (st && order_of(st) == ORDER_LV) {
		li_af_stop(1);
		if (order_of(st) == ORDER_LV)
			return;			/* refused for now, as in S-AF: again with the next message */
	}
	LI.mf = 0;
}

__attribute__((section(".text.li_after"))) void li_after(u32 message, u32 param)
{
	u32 st = AF_STATE;

	if (message != MSG_LOG || param != 1 || LI.mf || !st || order_of(st) || !idle_mf((const volatile u8 *)st) || (u8)li_af_magnified() == 1)
		return;
	li_af_start(ORDER_LV);
	if (order_of(st) == ORDER_LV)
		LI.mf = 1;
}

/* from li_tick */
static void measure_mf(bool want)
{
	u32 st = AF_STATE;

	if (!st)
		return;
	want = want && ((const volatile u8 *)st)[ST_MODE] == 1;
	if (LI.mf ? want : !want) {
		if (!want || LI.pics != LI.seen)
			LI.ask = 0;
		return;
	}
	if (want && (order_of(st) || !idle_mf((const volatile u8 *)st)))
		return;
	if (LI.ask & 15) {
		LI.ask--;
		return;
	}
	if (want && LI.ask >> 4 >= ASK_MOST)
		return;
	LI.ask = (LI.ask & 0xF0) + (0x10 | ASK_WAIT);
	li_af_send(MSG_LOG, want);
}

/* true when the bar on the screen must change */
static bool meter(void)
{
	u32 now = li_time(), v, l, lit, peak;
	bool fresh, single = LI.single;

	LI.point = (u8)li_prop(PROP_AREA, 0) == 2 ? ALL : (v = li_prop(PROP_POINT, 0) & 0xFFFF) < POINTS ? v : POINTS / 2;
	l = LI.now;
	fresh = LI.pics != LI.seen;
	LI.seen = LI.pics;
	if (fresh)
		LI.fresh_at = now;
	/* after an S-AF run the lens goes to the sharpest place it has passed: show that */
	if (single && !fresh && LI.best && since(now, LI.pic_at) >= DONE_US) {
		l = LI.best;
		if (l != LI.value)
			fresh = true;
	}
	if (!l)
		fresh = false;
	if (!fresh) {
		if (!LI.bar || since(now, LI.fresh_at) < (single ? LOCK_US : HOLD_US))
			return false;
		LI.bar = 0;
		return true;
	}
	LI.value = l;
	lit = l <= LEVEL_LOW ? 0 : ((l - LEVEL_LOW) * CELLS + LEVEL_SPAN / 2) / LEVEL_SPAN;
	if (lit > CELLS)
		lit = CELLS;
	if (!LI.bar || lit >= LI.hold || since(now, LI.hold_at) >= PEAK_US) {
		LI.hold = lit;
		LI.hold_at = now;
	}
	peak = LI.hold > lit ? LI.hold : 0;
	if (LI.bar && LI.lit == lit && LI.peak == peak)
		return false;
	LI.bar = 1;
	LI.lit = lit;
	LI.peak = peak;
	return true;
}

/* From feature_border's live view tag builder, a live view screen for photos only. */
__attribute__((section(".text.li_tick"))) void li_tick(u32 obj)
{
	volatile u16 *tag = (volatile u16 *)(obj + OBJ_TAG);
	u32 dist = NONE, depth = NONE;
	bool changed;

	if ((u8)li_prop(KEY_SWITCH, IDX_SWITCH) == 1 && (u8)li_prop(PROP_INFO, 0) != 0) {
		dist = focus_filter(focus_read());
		if (dist != NONE)
			depth = depth_of_field(dist, li_focal(), li_prop(PROP_AV, 0) & 0xFFFF);
		measure_mf(true);
		changed = meter();
#ifdef LI_DIAG
		changed = true;
#endif
	} else {
		measure_mf(false);
		changed = LI.bar;
		LI.bar = 0;
	}
	if (changed || dist != LI.dist || depth != LI.depth) {
		LI.dist = dist;
		LI.depth = depth;
		LI.flip ^= 1;
	}
	if (dist == NONE && !LI.bar)
		return;
	if (!*tag)
		*tag = TAG_ONLY;
	if (LI.flip)
		*tag |= TAG_FLIP;
}

/* ---- drawing ---- */

enum { AT_X = 100, AT_Y = 233, LINE = 23, BAR_Y = 281 };	/* where the E-M10 II port has them */
enum { BLACK = 0x10, GREY = 0x06, EDGE = 0x05, WHITE = 0x04, GREEN = 0x07, YELLOW = 0x01 };	/* live view palette 0x622f6cb0, all opaque */

/* patch.py (font.py): for each letter {code, width, rectangles of the outline, of the edge, of the ink}, then the rectangles,
 * 3 bytes each: x0, y0, x1, y1 in 5 bits each from the lowest, both ends included */
extern const u8 LETTERS[];

static const u8 *letter(u8 c)
{
	const u8 *p = LETTERS;

	while (p[0] && p[0] != c)
		p += 5 + 3 * (p[2] + p[3] + p[4]);
	return p;				/* the last one, 0, is the space */
}

static void fill(void *gc, u32 x0, u32 y0, u32 x1, u32 y1, u32 color)
{
	u16 r[4];

	r[0] = x0;
	r[1] = y0;
	r[2] = x1;
	r[3] = y1;
	li_rect(gc, r, color);
}

static void draw_line(void *gc, const char *s, u32 y)
{
	static const u8 color[3] = { BLACK, EDGE, WHITE };
	u32 x = AT_X;

	for (; *s; s++) {
		const u8 *p = letter((u8)*s), *q = p + 5;

		for (u32 k = 0; k < 3; k++)
			for (u32 n = p[2 + k]; n; n--, q += 3) {
				u32 v = q[0] | q[1] << 8 | q[2] << 16;

				fill(gc, x + (v & 31), y + (v >> 5 & 31), x + (v >> 10 & 31), y + (v >> 15), color[k]);
			}
		x += p[1];
	}
}

/* ten cells in a black bar */
static void draw_bar(void *gc)
{
	u32 lit = LI.lit, peak = LI.peak, x = AT_X;

	fill(gc, x, BAR_Y, x + 6 * CELLS + 1, BAR_Y + 8, BLACK);
	for (u32 k = 0; k < CELLS; k++, x += 6)
		fill(gc, x + 2, BAR_Y + 2, x + 5, BAR_Y + 6, k < lit ? lit == CELLS ? GREEN : WHITE : k + 1 == peak ? YELLOW : GREY);
}

#ifdef LI_DIAG
static char *number(char *p, char name, u32 v)
{
	*p++ = name;
	if (v > 99)
		*p++ = '0' + v / 100 % 10;
	*p++ = '0' + v / 10 % 10;
	*p++ = '0' + v % 10;
	*p++ = ' ';
	return p;
}
#endif

/* From feature_border's draw hook. */
__attribute__((section(".text.li_paint"))) void li_paint(void *gc)
{
	char s[40];
	u32 dist = LI.dist, depth = LI.depth;

	if (LI.bar)
		draw_bar(gc);
#ifdef LI_DIAG
	if (dist != NONE) {
		/* F state of the autofocus's contrast part, c pictures, m grid (columns, rows), k level, D best of the S-AF run (o: none), x 10 */
		char *p = number(number(s, 'F', *(volatile u32 *)0x622C0010u), 'c', LI.pics % 100);

		p = number(p, 'm', (LI.grid >> 4) * 100 + (LI.grid & 15));
		p = number(number(p, 'k', LI.now * 10 / 256), LI.single ? 'D' : 'o', LI.best * 10 / 256);

		*p = 0;
		draw_line(gc, s, BAR_Y + 12);
	}
#endif
	if (dist == NONE)
		return;
	s[0] = 'F';
	s[1] = 'D';
	s[2] = ' ';
	*distance_text(s + 3, dist) = 0;
	draw_line(gc, s, AT_Y);
	if (depth == NONE)
		return;
	s[0] = 'D';
	s[1] = 'o';
	s[2] = 'F';
	s[3] = ' ';
	*distance_text(s + 4, depth) = 0;
	draw_line(gc, s, AT_Y + LINE);
}
