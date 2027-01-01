/* feature_screenshot - button function "Screenshot": what the display shows, as C:\SHOTnnnn.PNG (E140 v1.1).
 *
 * shot_key sees every key event before the screens do (glue.s). The press of a button whose Button Function is Screenshot
 * is taken out and wakes our own task, which copies the shown layers (three for pictures, three for menus and icons), puts
 * them together line by line and writes the file. The copy goes into the first block of the camera's own picture memory,
 * borrowed through the camera's own calls and only while nothing else that is laid over it is in use. In playback, or when
 * the block is in use, the layers are read straight from the display's memory; nothing is borrowed then.
 * Nothing is written while a USB cable is in (asked at each press), and a file being written is given up when a key event
 * sees one: the camera's idea of the card may then be out of date.
 * Fast: the picture is copied right after the press, before the card is searched for a free number; the copy is read through
 * the cache, the file is put together four bytes at a time.
 * "SAVING" stands on the display while a live view or menu picture is saved: drawn into the uppermost menu layer, only where
 * that is all one color, so it is taken out of our copy and off the display exactly; nowhere if there is no such place. In
 * playback the file is read straight from the display: the sign is taken out of each line as it is read (sign_strip); never
 * in movie mode. A press refused because a file is being saved turns
 * the sign black on white until the end. The sign is drawn by our task only; the key event only counts the refusal.
 *
 * Method, and the rules for the borrowed block: fenykl (sdk/lib/shot.c, shot_pix.c), MIT License, Copyright (c) 2026 Josef
 * Gajdusek, by way of Caduceus for the E-M10 Mark II. The idea of the button function and of drawing the second picture
 * layer in its own window: Olympus-EM5ii-Firmware (yogihybo), Apache License 2.0. All addresses were found again on E140
 * (docs/screenshot.md). Compiled by regen.sh to shot.gen.s. MN103 base ISA. */

typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;

#define R32(a) (*(volatile u32 *)(a))
#define R16(a) (*(volatile u16 *)(a))
#define R8(a) (*(volatile u8 *)(a))
#define PART __attribute__((noinline))		/* small enough to find room for */
#define CACHED(a) ((u32)(a) - 0x40000000u)	/* 0xa0000000..0xbfffffff only */

#define FUNC_ID 3265u
#define EV_KEY 0x0200u			/* event >> 16; release: 0x0201 */
#define KEY_USB 0x400u
#define PROP_FUNC 0xECC2u
#define PROP_FUNC_LENS 0xECE2u

#define GUI_SUPER 0x61FB1DF1u
#define SS_LIVE 1u
#define SS_REC 2u			/* live view with a value being changed, or without icons */
#define SS_MENU_LIVE 4u			/* Super Control Panel, Live Control */
#define SS_PLAY 6u
#define SS_MENU 0x11u
#define MOVIE_STATE 0x61FA74FCu		/* 15..19 in movie mode */

#define VSC 0x9C000000u
#define VSC_LATCHED 0x400u		/* what is shown now, of 0x30..0x64 */
#define V_ENABLE 0x30u
#define V_ADDR 0x38u			/* six layers: IMG1..3, OSD1..3 */
#define V_PITCH 0x50u			/* bytes per line / 64 */
#define V_WIN 0xA4u			/* 3 words each */
#define V_AREA 0xF8u
#define V_IMGCTL 0x194u
#define V_LEVEL 0x2E0u			/* OSD1..3; 0 = off */
#define OSD_PALETTES 0x60ED2EE8u	/* pointers to {R, G, B, alpha 0..31} of OSD1..3 */

#define POOL_TABLE 0x60537B94u		/* {id, pool} */
#define POOLS 90u
#define BLOCK_SIZE 0x1EFA000u		/* what we need of a block: the layers, and the finished file from +BLOCK_FILE */
#define BLOCK_FILE 0x1000000u		/* the block is any one fw_block_get hands out (ST.base), not only the first (0xb0000000) */

#define LIVE_W 640u			/* live view on the monitor: the window starts 8 columns before the picture */
#define LIVE_SKIP 8u

#define SIGN_W 84u			/* bytes = pixels of a menu layer */
#define SIGN_H 22u
#define SIGN_BUFS 3u			/* the camera may show a layer from more than one buffer */

#define BUF_SIZE 0x4000u		/* the most malloc gives */
#define STACK_SIZE 0x1800u

extern void *fw_open(const char *path, const char *mode);
extern int fw_close(u32 fp);
extern int fw_write(u32 buf, u32 n, u32 fp);
extern int fw_remove(const char *path);
extern int fw_mounted(void);
extern u32 fw_key(u32 code);
extern u32 fw_prop(u32 id, u32 element);
extern void *fw_malloc(u32 n);
extern void fw_flush(void);
extern u32 fw_lock(void);
extern void fw_unlock(u32 token);
extern u32 fw_mode(void);
extern void fw_mode_set(u32 mode);
extern u32 fw_map(u32 bus);
extern void fw_sleep(u32 ms);
extern int fw_wait(int ms);
extern int fw_wake(int id);
extern int fw_task(u32 stack, u32 stack_size);
extern int fw_block_get(u16 *id);
extern u32 fw_block_at(u32 id);
extern void fw_block_free(u32 id);

struct plane {
	u32 at, pitch;			/* 0 = not shown */
	int x, y, w, h;			/* its window on the display */
	u32 sh, sv;			/* source steps for each pixel of the display, 1/4096 */
	u32 kind, solid;		/* below; RGB: no alpha of its own */
	u32 bytes, rows;		/* of the source that are used */
	u32 skip;			/* columns at the left that stay black */
};
enum { YC, RGB, OSD };
struct state {
	int task;			/* 0 = not made yet */
	volatile u32 busy;
	u32 usb_seen, buf;		/* write buffer, never given back; uncached */
	u32 next, scanned;
	u32 written, result;		/* files written, last result: 0 written; 1, 3, 14 card write failed; 2 card, USB or memory
					 * changed; 10 no card; 11 no number; 12 unknown display; 13 not opened; 15 live view or menu
					 * and no usable picture block (nothing written, rather than a torn picture) */
	u32 lent;			/* the last one: made from a copy */
	u32 fp, out, crc, a, b;
	u32 w, h;
	u32 *line;			/* one line of a layer */
	u8 *row;			/* one line of the picture */
	u8 *pal;			/* 3 x 128 entries, alpha 0..32 */
	struct plane *plane;		/* six */
	u32 presses, refused;		/* for the self-test: presses of a Screenshot button, why the last was refused */
	u32 base;			/* the last one: address of the block fw_block_get handed out, 0 = none (lent = 0: refused by the checks) */
	u32 sign_layer, sign_pitch;	/* 92: layer of the sign (3..5, 0 = none) and its pitch on the display */
	u32 sign_x, sign_y, sign_was;	/* 100: where (bytes, lines) and the one color that was there (4 pixels) */
	u32 sign_ink;			/* 112: color index of the letters << 8 | of the ground */
	u32 sign_n, sign_at[SIGN_BUFS];	/* 116: the buffers it is drawn in */
	u32 nack, nack_at;		/* 132: presses refused while busy (key event), the count when this file was begun (task) */
	u32 inv;			/* 140: sign drawn black on white */
	u32 *crcs;			/* 144: 256 entries, in the task's block; 0 = not yet */
};
/* ST is at a run-time address: sh_hook (glue.s) allocates and zeroes it and keeps its address at SH_STP. Every use goes through
 * this pointer: "mov _ST,aN", which patch.py (through_pointer) turns into the load of SH_STP. */
static inline struct state *stp(void)
{
	struct state *p;

	__asm__("mov _ST,%0" : "=a"(p));
	return p;
}
#define ST (*stp())
enum { R_NONE, R_MOVIE, R_BUSY, R_USB, R_BUF, R_STACK, R_TASK };

struct key { u16 code, prop, element, shy; };	/* shy: keeps its own job in playback and its erase questions */
static const struct key keys[6] = {		/* the buttons of this camera that a function can be given to, but the arrows */
	{ 0x1208, PROP_FUNC, 0, 0 },	/* AEL/AFL */
	{ 0x120A, PROP_FUNC, 1, 0 },	/* movie button */
	{ 0x1209, PROP_FUNC, 2, 0 },	/* magnifier */
	{ 0x0084, PROP_FUNC, 5, 1 },	/* Delete (feature_scp_button) */
	{ 0x1224, PROP_FUNC, 3, 1 },	/* SCP (feature_scp_button) */
	{ 0x2202, PROP_FUNC_LENS, 0, 0 },	/* L-Fn */
};
static const u32 crc4[16] = {
	0x00000000, 0x1DB71064, 0x3B6E20C8, 0x26D930AC, 0x76DC4190, 0x6B6B51F4, 0x4DB26158, 0x5005713C,
	0xEDB88320, 0xF00F9344, 0xD6D6A3E8, 0xCB61B38C, 0x9B64C2B0, 0x86D3D2D4, 0xA00AE278, 0xBDBDF21C,
};
static const char rd[] = "r", wr[] = "w";

static int movie(void)
{
	return R32(MOVIE_STATE) - 15u < 5u;
}

/* 1 = the event is ours and goes no further */
int shot_key(u32 event)
{
	const struct key *k;
	u32 mem, usb, press, super = R8(GUI_SUPER);

	if (event >> 24 != 2)
		return 0;
	usb = fw_key(KEY_USB) != 1;
	if (usb && ST.busy)
		ST.usb_seen = 1;		/* gives up the file being written */
	for (k = keys; k->code != (event & 0xFFFF); k++)
		if (k == keys + 5)
			return 0;
	if ((fw_prop(k->prop, k->element) & 0xFFFF) != FUNC_ID)
		return 0;
	if (k->shy && super != SS_LIVE && super != SS_REC && super != SS_MENU_LIVE && super != SS_MENU)
		return 0;
	press = event >> 16 == EV_KEY;
	if (press)
		ST.presses++;
	if (movie() && super != SS_PLAY && super != SS_MENU) {
		if (press)
			ST.refused = R_MOVIE;
		return 0;
	}
	if (!press)
		return 1;
	if (ST.busy) {
		ST.refused = R_BUSY;
		ST.nack++;			/* shown by the task (sign_show), never drawn here */
		return 1;
	}
	if (usb) {
		ST.refused = R_USB;
		return 1;
	}
	ST.usb_seen = 0;
	if (!ST.buf)
		ST.buf = (u32)fw_malloc(BUF_SIZE);
	if (!ST.buf) {
		ST.refused = R_BUF;
		return 1;
	}
	ST.refused = R_NONE;
	if (ST.task > 0) {
		ST.busy = 1;
		fw_wake(ST.task);
		return 1;
	}
	if (!ST.row) {			/* stack, then our lines and colors: used by the CPU only, so through the cache */
		mem = (u32)fw_malloc(BUF_SIZE);
		if (!mem) {
			ST.refused = R_STACK;
			return 1;
		}
		ST.next = mem;		/* until the task runs */
		mem = CACHED((mem + STACK_SIZE + 63) & ~63u);
		ST.line = (u32 *)mem;
		ST.row = (u8 *)mem + 4096;
		ST.pal = ST.row + 3072;
		ST.plane = (struct plane *)(ST.pal + 3 * 512);
	}
	ST.busy = 1;			/* before the task starts */
	ST.task = fw_task(ST.next, STACK_SIZE);
	if (ST.task <= 0) {
		ST.busy = 0;
		ST.refused = R_TASK;
	}
	return 1;
}

/* --- the file --- */

static void put(u32 v)
{
	u32 c = ST.crc ^ v;

	R8(ST.out++) = (u8)v;
	c = c >> 4 ^ crc4[c & 15];
	ST.crc = c >> 4 ^ crc4[c & 15];
}

static void put32(u32 v)
{
	int i;

	for (i = 0; i < 4; i++, v <<= 8)
		put(v >> 24);
}

static void chunk(u32 len, u32 type)
{
	put32(len);
	ST.crc = 0xFFFFFFFF;
	put32(type);
}

static void chunk_end(void)
{
	put32(~ST.crc);
}

static u32 out_start(void)		/* whole cache lines of our own */
{
	return (ST.buf + 63) & ~63u;
}

static int send(void)
{
	u32 from = out_start(), n = ST.out - from;

	if (ST.lent)			/* in memory: goes to the card at the end */
		return 1;

	ST.out = from;
	return fw_write(from, n, ST.fp) == (int)n;
}

static void path_of(char *s, u32 n)
{
	static const char form[] = "C:\\SHOT0000.PNG";
	int i;

	for (i = 0; i < 16; i++)
		s[i] = form[i];
	for (i = 10; i > 6; i--, n /= 10)
		s[i] = (char)('0' + n % 10);
}

static int exists(u32 n)
{
	char path[16];
	u32 fp;

	path_of(path, n);
	fp = (u32)fw_open(path, rd);
	if (fp)
		fw_close(fp);
	return fp != 0;
}

/* The first free number: the end of the run from 0 is searched once, then we go on from the last one. */
static PART u32 number(void)
{
	u32 step;

	if (!ST.scanned) {
		ST.next = 0;
		for (step = 8192; step; step >>= 1)
			if (ST.next + step <= 10000 && exists(ST.next + step - 1))
				ST.next += step;
		ST.scanned = 1;
	}
	while (ST.next < 10000 && exists(ST.next))
		ST.next++;
	return ST.next;
}

/* --- the layers --- */

static u32 vsc(u32 at)
{
	return R32(VSC + at);
}

/* Where layer p is read from now; 0 = not memory that can be read. The camera's register leaves the top bit out (seen on the
 * camera: 0x5f02e000 for the picture memory at 0xdf02e000), the emulator's does not. */
static u32 shown(u32 p)
{
	u32 a = vsc(VSC_LATCHED + V_ADDR + 4 * p) | 0x80000000u;

	return a - 0xA0000000u < 0x40000000u && !(a & 3) ? a : 0;
}

/* The display as it is now; 0 = one we do not know (HDMI) */
static PART int layers(void)
{
	static const u16 scale[6] = { 0x104, 0x118, 0x130, 0x148, 0x160, 0x178 };
	u32 p, i, win, a, n, z, x0 = vsc(V_AREA) >> 16, y0 = vsc(V_AREA + 4) >> 16;

	ST.sign_layer = 0;
	ST.w = vsc(V_AREA) & 0xFFFF;
	ST.h = vsc(V_AREA + 8) & 0xFFFF;
	if (!((ST.w == 720 && ST.h == 480) || (ST.w == 1024 && ST.h == 768)))
		return 0;
	for (p = 0; p < 6; p++) {
		struct plane *l = ST.plane + p;

		win = V_WIN + 12 * p;
		l->x = (int)(vsc(win) >> 16) - (int)x0;
		l->y = (int)(vsc(win + 4) >> 16) - (int)y0;
		l->w = (int)(vsc(win) & 0xFFFF);
		l->h = (int)(vsc(win + 8) & 0xFFFF);
		l->pitch = 64 * vsc(VSC_LATCHED + V_PITCH + 4 * p);
		z = vsc(scale[p]);
		l->sh = z & 1 ? vsc(scale[p] + 4) : 4096;
		l->sv = z & 16 ? vsc(scale[p] + 12) : 4096;
		l->at = 0;
		if (!(vsc(VSC_LATCHED + V_ENABLE) & 0x20 >> p) || l->w < 1 || l->h < 1 || l->w > 2048 || l->h > 2048)
			continue;
		n = (((u32)l->w - 1) * l->sh + 2048 >> 12) + 1;
		l->rows = (((u32)l->h - 1) * l->sv >> 12) + 1;
		if (p < 3) {
			a = vsc(V_IMGCTL + 4 * p);
			i = a >> 20 & 15;
			if ((i && i != 3) || !(a & 0x1FF))
				continue;
			l->kind = i ? RGB : YC;
			l->solid = !(a & 0x1000);
			l->bytes = i ? 4 * n : 2 * (n + 1 & ~1u);
		} else {
			const volatile u8 *s = (const volatile u8 *)R32(OSD_PALETTES + 4 * (p - 3));
			u8 *d = ST.pal + 512 * (p - 3);

			if (!(vsc(V_LEVEL + 4 * (p - 3)) & 0x1FF))
				continue;
			l->kind = OSD;
			l->bytes = n + 3 & ~3u;
			for (i = 0; i < 512; i++)	/* only the third has more than 32 */
				d[i] = p < 5 && i >= 128 ? 0 : (i & 3) == 3 ? s[i] + (s[i] > 15) : s[i];
		}
		if (l->bytes <= 4096 && l->pitch >= l->bytes)
			l->at = shown(p);
		/* what is left of the picture is old memory; the camera's own screen does not show it (seen on the camera) */
		l->skip = !p && l->kind == YC && l->w == (int)LIVE_W && ST.w == 720 && l->sh == 4096 && (l->at & 0xFF) == 0x40
			&& R8(GUI_SUPER) != SS_PLAY ? LIVE_SKIP : 0;
		/* the sign goes into the uppermost menu layer (drawn last: OSD1, then OSD3, OSD2), one we reach directly */
		if (p > 2 && l->at && l->at < 0xC0000000u && !(l->pitch & 3) && l->bytes >= 128 && ST.sign_layer != 3) {
			ST.sign_layer = p;
			ST.sign_pitch = l->pitch;
		}
	}
	return 1;
}

/* Lines out of a layer. Memory from 0xc4000000 on is reached through a window that the whole camera shares: interrupts are off
 * until it is back as it was, so not too many lines at a time. */
static PART void lines_in(u32 to, const struct plane *l, u32 first, u32 count)
{
	u32 from = l->at + first * l->pitch, base = 0, slice = 0, token = 0, mode = 0, n;
	const u32 window = from + count * l->pitch > 0xC4000000u;

	if (window) {
		token = fw_lock();
		mode = fw_mode();
	}
	fw_flush();
	for (; count; count--, from += l->pitch, to += l->bytes) {
		const u32 *s;
		volatile u32 *d = (volatile u32 *)to;

		if (from >> 27 != slice) {
			slice = from >> 27;
			base = from & 0xF8000000u;
			if (from >= 0xC4000000u)
				base = fw_map(from) & 0xF8000000u;
			if (base < 0xC0000000u)
				base = CACHED(base);
		}
		n = 0x08000000u - (from & 0x07FFFFFFu);
		n = (l->bytes < n ? l->bytes : n) / 4;
		for (s = (const u32 *)(base | (from & 0x07FFFFFFu)); n; n--)
			*d++ = *s++;
	}
	if (window) {
		fw_mode_set(mode);
		fw_unlock(token);
	}
}

/* Playback and movie mode: straight from the display's memory, never a block */
static int direct(void)
{
	return movie() || R8(GUI_SUPER) == SS_PLAY;
}

/* Playback (not movie mode): the sign is drawn, and taken out of each line of the file as it is read (sign_strip) */
static int play(void)
{
	return !movie() && R8(GUI_SUPER) == SS_PLAY;
}

/* Is the block we hold (ST.base, from pool 0) one we may use: as large as we need, inside pool 0 */
static int block_fits(void)
{
	u32 d = R32(POOL_TABLE + 4), b;

	if (!d || R32(d + 12) < BLOCK_SIZE)
		return 0;
	b = R32(d + 8);
	return ST.base >= b && ST.base + BLOCK_SIZE <= b + R32(d + 12) * R16(d + 0x18);
}

/* May the block we hold (ST.base) be used now: no other pool that lies over it is in use. Pool 0 is the one we hold a block
 * of; its blocks do not overlap each other */
static int block_ok(void)
{
	u32 i, d, base, all;

	if (movie() || R8(GUI_SUPER) == SS_PLAY)
		return 0;
	for (i = 1; i < POOLS; i++) {
		d = R32(POOL_TABLE + 8 * i + 4);
		if (!d)
			continue;
		base = R32(d + 8);
		all = R16(d + 0x18);
		if (base < ST.base + BLOCK_SIZE && base + R32(d + 12) * all > ST.base && R16(d + 0x14) != all)
			return 0;
	}
	return 1;
}

/* 0 = go on */
static PART int stop(void)
{
	return ST.usb_seen || !fw_mounted() || (ST.lent && !block_ok()) ? 2 : 0;
}

/* --- the sign --- */

/* four pixels of it, at x (bytes, a multiple of 4) and y of the sign */
static PART u32 sign_word(u32 x, u32 y)
{
	struct state *const s = stp();
	static const u8 font[7][6] = {		/* SAVING, 5 x 7, drawn twice as large; the highest bit is on the left */
		{ 0x0E, 0x0E, 0x11, 0x0E, 0x11, 0x0E }, { 0x11, 0x11, 0x11, 0x04, 0x19, 0x11 }, { 0x10, 0x11, 0x11, 0x04, 0x19, 0x10 },
		{ 0x0E, 0x1F, 0x11, 0x04, 0x15, 0x17 }, { 0x01, 0x11, 0x11, 0x04, 0x13, 0x11 }, { 0x11, 0x11, 0x0A, 0x04, 0x13, 0x11 },
		{ 0x0E, 0x11, 0x04, 0x0E, 0x11, 0x0F },
	};
	u32 i, v = 0, c, cy = (y - 4) / 2, ink = s->sign_ink >> 8, ground = s->sign_ink & 255;

	if (s->inv) {
		c = ink;
		ink = ground;
		ground = c;
	}
	for (i = 0; i < 4; i++) {
		c = (x + i - 6) / 2;
		c = cy < 7 && c < 36 && c % 6 < 5 && font[cy][c / 6] >> (4 - c % 6) & 1 ? ink : ground;
		v |= c << 8 * i;
	}
	return v;
}

/* what: 0 = is it all the one color there? 1 = draw it; 2 = put the color back where the sign still stands */
static PART int sign_do(u32 at, u32 pitch, u32 what)
{
	struct state *const s = stp();
	u32 x, y, v;

	at += s->sign_y * pitch + s->sign_x;
	for (y = 0; y < SIGN_H; y++, at += pitch)
		for (x = 0; x < SIGN_W; x += 4) {
			v = sign_word(x, y);
			if (!what) {
				if (R32(at + x) != s->sign_was)
					return 0;
			} else if (what == 1) {
				R32(at + x) = v;
			} else if (R32(at + x) == v) {
				R32(at + x) = s->sign_was;
			}
		}
	return 1;
}

/* Called again and again while the file is made: the camera may show the layer from another buffer by then. Draws only where
 * the place is still all the one color; a press refused meanwhile turns it black on white. */
static PART void sign_show(void)
{
	struct state *const s = stp();
	const struct plane *l;
	const u8 *c;
	u32 a, i, n, x, y, ink = 0;

	if (!s->sign_layer || !(s->lent || play()))	/* movie mode: never */
		return;
	if (s->nack != s->nack_at && !s->inv && s->sign_n) {
		for (i = 0; i < s->sign_n; i++)
			sign_do(s->sign_at[i], s->sign_pitch, 2);
		s->inv = 1;
		for (i = n = 0; i < s->sign_n; i++)
			if (sign_do(s->sign_at[i], s->sign_pitch, 0)) {
				sign_do(s->sign_at[i], s->sign_pitch, 1);
				s->sign_at[n++] = s->sign_at[i];
			}
		s->sign_n = n;
		if (!n)
			return;
	}
	a = shown(s->sign_layer);
	if (!a || a >= 0xC0000000u || s->sign_n >= SIGN_BUFS)
		return;
	for (i = 0; i < s->sign_n; i++)
		if (s->sign_at[i] == a)
			return;
	if (!s->sign_n) {
		l = s->plane + s->sign_layer;
		c = s->pal + 512 * (s->sign_layer - 3);
		s->sign_ink = 0;
		for (i = 1; i < 32; i++) {	/* a white and a black that cover what is below */
			c += 4;
			if (c[3] != 32)
				continue;
			if (c[0] > 200 && c[1] > 200 && c[2] > 200)
				ink = i << 8;
			else if (c[0] < 40 && c[1] < 40 && c[2] < 40)
				s->sign_ink = i;
		}
		if (!ink || !s->sign_ink) {
			s->sign_layer = 0;
			return;
		}
		s->sign_ink |= ink;
		for (y = 4; y + SIGN_H <= l->rows / 5; y += 12)		/* a place of one color, from the top right corner on */
			for (x = l->bytes - SIGN_W - 8 & ~3u; x < l->bytes; x -= 32) {
				s->sign_x = x;
				s->sign_y = y;
				s->sign_was = R32(a + y * s->sign_pitch + x);
				if (s->sign_was == (s->sign_was & 255) * 0x01010101u && sign_do(a, s->sign_pitch, 0))
					goto found;
			}
		s->sign_layer = 0;
		return;
	}
	if (!sign_do(a, s->sign_pitch, 0))
		return;
found:
	s->sign_at[s->sign_n++] = a;
	sign_do(a, s->sign_pitch, 1);
}

/* Playback: the file is read straight from the display. Row `row` of the sign's layer, just read into ST.line: every word
 * that is a word of the sign (either way round: it may have been inverted meanwhile) gets the one color back. */
static PART void sign_strip(u32 row)
{
	struct state *const s = stp();
	u32 x, y = row - s->sign_y, k, v, *d = (u32 *)ST.line + s->sign_x / 4;

	if (y >= SIGN_H)
		return;
	for (x = 0; x < SIGN_W; x += 4, d++)
		for (k = 0; k < 2; k++) {
			v = sign_word(x, y);
			s->inv ^= 1;
			if (*d == v)
				*d = s->sign_was;
		}
}

/* Off the display: twice, as the camera may have copied it to its other buffer meanwhile */
static PART void sign_hide(void)
{
	struct state *const s = stp();
	u32 i, k, a;

	if (!s->sign_n)
		return;
	if (s->inv)
		fw_sleep(400);			/* the refusal is seen */
	for (k = 0; k < 2; k++) {
		for (i = 0; i < s->sign_n; i++)
			sign_do(s->sign_at[i], s->sign_pitch, 2);
		a = shown(s->sign_layer);
		if (a && a < 0xC0000000u)
			sign_do(a, s->sign_pitch, 2);
		if (!k)
			fw_sleep(60);
	}
	s->sign_n = 0;
}

/* Copies the shown layers into the block and points the layers at the copy. 0 = done */
static PART int copy_all(u32 to)
{
	u32 p, i, y, n, a, tries, changes, per;
	const u32 buf = out_start();

	for (p = 0; p < 6; p++) {
		struct plane *l = ST.plane + p;

		if (!l->at)
			continue;
		per = 8192 / l->bytes;
		for (tries = 0; tries < 4; tries++) {
			a = shown(p);
			for (i = 0; p < 3 && i < 60 && shown(p) == a; i++)	/* live view: start at a new picture */
				fw_sleep(1);
			l->at = a = shown(p);
			if (!a)
				break;
			for (y = changes = 0; y < l->rows; y += n) {
				u32 d = to + y * l->bytes, s = buf;

				n = l->rows - y < per ? l->rows - y : per;
				if (stop())
					return 2;
				if (a < 0xC0000000u) {		/* both in reach at the same time */
					lines_in(d, l, y, n);
				} else {
					lines_in(buf, l, y, n);
					for (i = n * l->bytes / 4; i; i--, d += 4, s += 4)
						R32(d) = R32(s);
				}
				if (shown(p) != a) {
					a = shown(p);
					changes++;
				}
			}
			if (changes < (p < 3 ? 2 : 1))
				break;
		}
		if (!l->at)
			continue;
		l->at = to;
		l->pitch = l->bytes;
		if (ST.sign_n && p == ST.sign_layer)
			sign_do(to, l->bytes, 2);	/* our sign is not part of the picture */
		to += l->rows * l->bytes;
	}
	fw_flush();				/* the copy is read through the cache from here on */
	return 0;
}

/* --- a line of the picture --- */

static u32 clamp(int v)
{
	return v < 0 ? 0 : v > 0xFFFFFF ? 255 : (u32)v >> 16;
}

static PART void draw(u32 p, int y)
{
	const struct plane *l = ST.plane + p;
	const u8 *s = (const u8 *)ST.line, *pal = ST.pal + 512 * p - 1536, *c;
	u32 at = 2048, step = l->sh, kind = l->kind, a = 256, k, v, pair = 0xFFFFFFFF;
	int x = l->x, end = x + l->w, w = (int)ST.w, r = 0, g = 0, b = 0, cr = 0, cg = 0, cb = 0;
	u8 *d = ST.row + 3 * x;

	y -= l->y;
	if (!l->at || y < 0 || y >= l->h)
		return;
	k = (u32)y * l->sv >> 12;
	if (ST.lent)
		s = (const u8 *)CACHED(l->at + k * l->pitch);
	else
		lines_in((u32)ST.line, l, k, 1);
	if (p == ST.sign_layer && ST.sign_ink && !ST.lent)
		sign_strip(k);
	x += (int)l->skip;
	d += 3 * l->skip;
	at += l->skip * step;
	for (; x < end; x++, d += 3, at += step) {
		k = at >> 12;
		if ((unsigned)x >= (unsigned)w)
			continue;
		if (kind == OSD) {
			c = pal + 4 * (s[k] & 127);
			a = c[3];
			if (!a) {			/* mostly: four at once */
				if (step == 4096 && !(k & 3) && *(const u32 *)(s + k) == s[k] * 0x01010101u) {
					x += 3;
					d += 9;
					at += 3 * 4096;
				}
				continue;
			}
			a *= 8;
			r = c[0]; g = c[1]; b = c[2];
		} else if (kind == RGB) {
			c = s + 4 * k;
			a = l->solid ? 255 : c[0];
			a += a >> 7;
			b = c[1]; g = c[2]; r = c[3];
		} else {
			int lum;

			v = ((const u32 *)s)[k >> 1];
			if (k >> 1 != pair) {		/* two pixels have the same color */
				int u = (int)(v >> 8 & 255) - 128, t = (int)(v >> 24) - 128;

				pair = k >> 1;
				cr = 91881 * t + 32768;
				cg = 32768 - 22554 * u - 46802 * t;
				cb = 116130 * u + 32768;
			}
			lum = (int)(k & 1 ? v >> 16 & 255 : v & 255) << 16;
			r = (int)clamp(lum + cr);
			g = (int)clamp(lum + cg);
			b = (int)clamp(lum + cb);
		}
		if (a == 256) {
			d[0] = (u8)r; d[1] = (u8)g; d[2] = (u8)b;
			continue;
		}
		k = 256 - a;
		d[0] = (u8)(((u32)r * a + d[0] * k + 128) >> 8);
		d[1] = (u8)(((u32)g * a + d[1] * k + 128) >> 8);
		d[2] = (u8)(((u32)b * a + d[2] * k + 128) >> 8);
	}
}

static PART void head(void)
{
	static const u8 sig[8] = { 0x89, 'P', 'N', 'G', 13, 10, 26, 10 };
	static const u16 regs[11][2] = { { 0x430, 1 }, { 0x438, 12 }, { 0xA4, 18 }, { 0xF8, 3 }, { 0x194, 3 }, { 0x2E0, 3 },
		{ 0x104, 1 }, { 0x118, 1 }, { 0x130, 1 }, { 28, 2 }, { 88, 1 } };	/* only registers that are read above; last: of ST, result of the file before, lent; block address */
	static const char key[8] = "Comment";
	u32 i, k, n, v;

	for (i = 0; i < 8; i++)
		put(sig[i]);
	chunk(13, 0x49484452);			/* IHDR */
	put32(ST.w); put32(ST.h);
	put32(0x08020000); put(0);
	chunk_end();
	chunk(8 + 46 * 9, 0x74455874);		/* tEXt: the display's settings, to find out about a wrong picture */
	for (i = 0; i < 8; i++)
		put((u32)key[i]);
	for (i = 0; i < 11; i++)
		for (n = 0; n < regs[i][1]; n++) {
			v = R32((i < 9 ? VSC : (u32)&ST) + regs[i][0] + 4 * n);
			for (k = 0; k < 8; k++, v <<= 4)
				put((v >> 28) + (v >> 28 < 10 ? '0' : 'a' - 10));
			put(' ');
		}
	chunk_end();
}

/* put for the whole line, with the picture's own checksum; four bytes at a time go out, this memory is slow */
static PART void put_row(void)
{
	const u8 *s = ST.row, *end = s + 3 * ST.w;
	const u32 *t = ST.crcs;
	u32 to = ST.out, c = ST.crc, a = ST.a, b = ST.b, w = 0, v;

	while (s < end) {
		v = *s++;
		a += v;
		b += a;
		c = t[(c ^ v) & 255] ^ c >> 8;
		if ((to & 3) == 0 && end - s >= 3) {
			w = v;
			v = *s++; a += v; b += a; c = t[(c ^ v) & 255] ^ c >> 8; w |= v << 8;
			v = *s++; a += v; b += a; c = t[(c ^ v) & 255] ^ c >> 8; w |= v << 16;
			v = *s++; a += v; b += a; c = t[(c ^ v) & 255] ^ c >> 8; w |= v << 24;
			R32(to) = w;
			to += 4;
		} else {
			R8(to++) = (u8)v;
		}
	}
	ST.out = to;
	ST.crc = c;
	ST.a = a % 65521;
	ST.b = b % 65521;
}

/* The file, to the card piece by piece, or into the borrowed memory. 0 = done */
static PART int make_file(void)
{
	static const u8 order[6] = { 0, 1, 2, 4, 5, 3 };	/* from the bottom to the top */
	u32 line = 3 * ST.w + 1, per = (BUF_SIZE - 64 - 32) / line, y = 0, turn = 0, n, i;

	ST.out = ST.lent ? ST.base + BLOCK_FILE : out_start();
	head();
	if (!send())
		return 1;
	ST.a = 1;
	ST.b = 0;
	while (y < ST.h) {
		n = ST.h - y < per ? ST.h - y : per;
		if (stop())
			return 2;
		i = n * line;
		chunk((y ? 0 : 2) + 5 + i + (y + n == ST.h ? 4 : 0), 0x49444154);	/* IDAT, not compressed */
		if (!y) {
			put(0x78);
			put(1);
		}
		put(y + n == ST.h);
		put(i & 255); put(i >> 8); put(~i & 255); put(~i >> 8 & 255);
		for (; n; n--, y++) {
			for (i = 0; i < 3 * ST.w; i++)
				ST.row[i] = 0;
			for (i = 0; i < 6; i++)
				draw(order[i], (int)y);
			put(0);
			ST.b += ST.a;
			put_row();
		}
		if (y == ST.h)
			put32(ST.b << 16 | ST.a);
		chunk_end();
		if (y == ST.h) {
			chunk(0, 0x49454E44);						/* IEND */
			chunk_end();
		}
		if (!send())
			return 3;
		sign_show();
		if (!(++turn & 7))
			fw_sleep(1);		/* the rest of the camera gets its turn */
	}
	return 0;
}

/* The finished file out of the borrowed memory */
static PART int save(void)
{
	u32 from = ST.base + BLOCK_FILE, end = ST.out, buf = out_start(), n, i;

	for (; from < end; from += n) {
		n = end - from < BUF_SIZE - 64 ? end - from : BUF_SIZE - 64;
		if (stop())
			return 2;
		for (i = 0; i < n; i += 4)
			R32(buf + i) = R32(from + i);
		sign_show();
		if (fw_write(buf, n, ST.fp) != (int)n)
			return 3;
	}
	return 0;
}

static PART int shoot(void)
{
	char path[16];
	u32 n;
	u16 id = 0;
	int r = 0;

	ST.sign_n = ST.inv = ST.sign_ink = 0;	/* sign_ink: set once a place for the sign was looked for */
	ST.nack_at = ST.nack;
	fw_flush();				/* nothing of the write buffer left in the cache */
	if (!fw_mounted())
		return 10;
	if (!layers())
		return 12;
	ST.lent = 0;
	ST.base = 0;
	if (!direct()) {			/* live view, menus: from a copy, or not at all (a torn picture otherwise) */
		if (!fw_block_get(&id)) {
			ST.base = fw_block_at(id);
			if (block_fits() && block_ok())
				ST.lent = 1;
			else
				fw_block_free(id);
		}
		if (!ST.lent)
			return 15;
	}
	sign_show();				/* at once, before anything that takes time (live view, menus, playback) */
	if (ST.lent)				/* the picture first: looking for a free number reads the card */
		r = copy_all(ST.base);
	n = number();
	if (n > 9999)
		r = 11;
	path_of(path, n);
	if (ST.lent && !r)			/* the file is opened when it is ready: the camera can be switched off at any time */
		r = make_file();
	if (!r) {
		ST.fp = (u32)fw_open(path, wr);
		if (!ST.fp) {
			r = 13;
		} else {
			r = ST.lent ? save() : make_file();
			if (fw_close(ST.fp) && !r)
				r = 14;
			if (r && !ST.usb_seen && fw_mounted())
				fw_remove(path);
		}
	}
	if (ST.lent) {
		fw_flush();			/* nothing of the block stays in the cache */
		fw_block_free(id);
	}
	sign_hide();
	if (r)
		return r;
	ST.next = n + 1;
	ST.written++;
	return 0;
}

void shot_task(void)
{
	u32 i, c, *t = (u32 *)(ST.plane + 6);	/* the end of our block: room for 1 KB */

	for (i = 0; i < 256; i++) {		/* the checksum a byte at a time: the same as two of crc4 */
		c = i >> 4 ^ crc4[i & 15];
		t[i] = c >> 4 ^ crc4[c & 15];
	}
	ST.crcs = t;
	for (;;) {
		ST.result = (u32)shoot();
		ST.busy = 0;
		fw_wait(-1);
	}
}
