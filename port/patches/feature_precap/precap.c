#include "fovea_port.h"

#define PRECAP_N                11u	/* frames kept until the full press */
#define PRECAP_AFTER            4u	/* once let go, stop saving after this many from the press on */
#define PRECAP_POOL_MIN         3u	/* picture buffers left free for the camera */
#define PRECAP_RING             12u	/* PRECAP_N + the newest frame */
#define PRECAP_POLL_MS          10u
#define PRECAP_STACK            4096u
#define PRECAP_PRIO             55u
#define PRECAP_READY_MS         100u
#define PRECAP_TAKE1_MS         1000u
#define PRECAP_END_MS           10000u
#define PRECAP_SYNC_MS          500u
#define PRECAP_BACK_MS          10000u

/* E140 Base sequence offsets */
#define PRECAP_O_MGR            0x248u
#define PRECAP_O_BUF            0x250u	/* current TakeBuff */
#define PRECAP_O_RECCTL         0x2A8u	/* RecordController */

/* E140 CapBuf_TakeBuff offsets */
#define PRECAP_B_HID            0xCu	/* take handle 1..25 */
#define PRECAP_B_STATE          0x38u	/* low nibble = main state */
#define PRECAP_B_MGR            0x44u
#define PRECAP_B_TAKED          5u	/* MAIN_TAKED_PIC */

/* TakePicContinueReq message: take handle of the new frame */
#define PRECAP_MSG_HID          0x1Cu

#define PRECAP_HT_N             26u
#define PRECAP_HT_SIZE          24u
#define PRECAP_HT_IMG           2u	/* u16 picture buffer id: pool << 8 | number */

/* E140 FW_SEQ_FLAGS bits (JudgeSeqAtt 0x6092E081) */
#define PRECAP_SILENT           0x10000u	/* "Silent H/L": Silent Sequential */
#define PRECAP_SKIP_ANY         (0x4000u | 0x8000u | 0x0008u)

/* E140 key codes (0x60117241 / 0x602d7206) */
#define PRECAP_KEY_FULL         0x02000101u
#define PRECAP_LVL_PRESS        1u
#define PRECAP_LVL_RELEASE      0u

/* E140 TAKE state IDs (0x60439B30) */
#define PRECAP_ST_TRIG2WAIT     5u
#define PRECAP_ST_FCSTAKE       7u
#define PRECAP_ST_STANDBY       11u
#define PRECAP_ST_STLRDY1       12u
#define PRECAP_ST_STLRDY2       13u
#define PRECAP_ST_STLTAKE       14u
#define PRECAP_ST_STLEND2       20u
#define PRECAP_ST_HSTAKE1       25u
#define PRECAP_ST_HSWAIT        26u
#define PRECAP_ST_HSRDY         27u
#define PRECAP_ST_HSEND         28u

#define PRECAP_PROP_SEQ         0x8391u
#define PRECAP_PROP_H           0x85B1u
#define PRECAP_PROP_SILENT      0xF101u
#define PRECAP_PROP_MOVIE       0x8551u
#define PRECAP_PROP_NR          0xF121u
#define PRECAP_PROP_TV          0xA02Au
#define PRECAP_TV_BULB          0x8000u
#define PRECAP_TV_COMPOSITE     0x8001u

#define PRECAP_SEQ_NONE         0u
#define PRECAP_SEQ_BASE         1u
#define PRECAP_GATE_KIND        0x4520u
#define PRECAP_GATE_TV          PRECAP_PROP_TV
#define PRECAP_GATE_MOVIE       1u

#define PRECAP_SLOTS            6u

enum { PC_NONE, PC_READY, PC_NOT_READY, PC_ERROR };
enum precap_mode { PRECAP_M_HOLD, PRECAP_M_COMMIT, PRECAP_M_CANCEL };
enum precap_fail {
	PRECAP_F_NONE,
	PRECAP_F_FLAGS, PRECAP_F_HEAD, PRECAP_F_FREE, PRECAP_F_POOLS, PRECAP_F_STALL,
	PRECAP_F_STATE, PRECAP_F_HANDLE, PRECAP_F_SLOT, PRECAP_F_SIDE, PRECAP_F_WALK,
	PRECAP_F_BAD, PRECAP_F_DEEP, PRECAP_F_HELD, PRECAP_F_USED, PRECAP_F_FLAG,
	PRECAP_F_REC, PRECAP_F_PEND, PRECAP_F_PASS, PRECAP_F_INSTALL, PRECAP_F_K_PRESS,
	PRECAP_F_K_BEFORE, PRECAP_F_K_TAKE1, PRECAP_F_K_RELEASE, PRECAP_F_K_SYNC,
	PRECAP_F_K_END, PRECAP_F_K_STATE, PRECAP_F_K_RING, PRECAP_F_K_DRAIN, PRECAP_F_TASK,
};
enum precap_cst { PRECAP_C_IDLE, PRECAP_C_WAIT, PRECAP_C_PASS, PRECAP_C_RUN, PRECAP_C_STOP, PRECAP_C_ABORT };

struct precap_keys {
	uint8_t shadow, snap, k0;
};

struct precap_burst {
	uint8_t on, ring;
};

struct precap_ctl {
	uint8_t st, rdy, take1, real_down, rel_ours, sync, need_up, live;
	uint32_t st_t, rdy_t, inj_t, rel_t, tend0, commits, holds0;
};

struct precap_state {
	uint8_t want, installed, armed, failed, ring, commit, check;
	uint8_t mode, fail, last_fail;
	uint16_t h, depth, hrd;
	uint32_t nr, offs, offs_seen, kept, gone, committed, holds, tends;
	uint32_t task, t_last, us, ms, check_t;
	uint32_t current[PRECAP_SLOTS];
	struct precap_keys k;
	struct precap_burst b;
	struct precap_ctl c;
	uint32_t ring_buf[PRECAP_RING];	/* held TakeBuffs, oldest first */
	uint8_t ring_id[PRECAP_RING];	/* their take handles */
};

_Static_assert(PRECAP_RING > PRECAP_N, "the newest frame needs a place too");
_Static_assert(sizeof(struct precap_state) <= FW_PRECAP_BADGE_AT - FW_PRECAP_STATE_AT,
	       "precap_state overlaps the badge byte");

#define precap (*(volatile struct precap_state *)FW_PRECAP_STATE_AT)
#define precap_plan (*(volatile uint32_t *)FW_PRECAP_PLAN_AT)

unsigned int precap_frame_done(void *seq);
void precap_take_fail(void *seq);
void precap_take_end(void *seq);
void precap_cont_req(void *seq, void *msg);
void precap_tkpc_done(void *seq);
void precap_tkp_done(void *seq);
void precap_main(void);
void pc_toggle(void);
uint32_t pc_sign(char *text);
void precap_half_up(void);

void *memset(void *to, int value, unsigned int n);
void *memset(void *to, int value, unsigned int n)
{
	for (uint8_t *p = to; n; n--)
		*p++ = (uint8_t)value;
	return to;
}

static const struct {
	uint32_t address, expected;
	const uint8_t *ours;
} precap_slots[PRECAP_SLOTS] = {
	{ 0x60B3A82Cu, 0x6092C598u, seq_frame_done_cb },
	{ 0x60B3B8D0u, 0x609491CEu, seq_take_fail_cb },
	{ 0x60B3A830u, 0x6092C7D2u, seq_take_end_cb },
	{ 0x60B3B5F0u, 0x6094E7A6u, seq_cont_req_cb },
	{ 0x60B3B4B0u, 0x6093D9C0u, seq_tkpc_done_cb },
	{ 0x60B3B4A4u, 0x6093D56Bu, seq_tkp_done_cb },
};

static const struct {
	uint16_t prop;
	uint8_t ne, v;
} precap_gate_props[] = {
	{ PRECAP_PROP_SEQ, 0, 1 },
	{ PRECAP_PROP_H, 0, 2 },
	{ PRECAP_PROP_SILENT, 0, 1 },
	{ 0x83A1u, 0, 0 },
	{ PRECAP_PROP_NR, 0, 0 },
	{ 0xC021u, 1, 2 },
	{ 0x85F1u, 0, 0 },
	{ 0x96C1u, 0, 0 },
	{ 0x96E2u, 0, 0 },
	{ 0xDE11u, 0, 0 },
	{ 0xE951u, 0, 0 },
	{ 0xC222u, 1, 2 },
};

#define PRECAP_GATE_PROPS (sizeof(precap_gate_props) / sizeof(precap_gate_props[0]))
#define PRECAP_SELECTED 3u

static uint32_t precap_prop(unsigned int id)
{
	uint32_t entry = fbody_prop_obj(id);
	uint32_t p;

	if (!fovea_dram_ptr(entry, 8))
		return ~0u;
	p = fovea_rd32(entry + 4);
	if ((id & 7u) == 4u)
		return fovea_dram_ptr(p, 4) ? fovea_rd32(p) : ~0u;
	if ((id & 7u) == 2u)
		return fovea_dram_ptr(p, 2) ? fovea_rd16(p) : ~0u;
	return fovea_dram_ptr(p, 1) ? fovea_rd8(p) : ~0u;
}

static uint32_t precap_gate_n(unsigned int n)
{
	for (unsigned int i = 0; i < n; i++) {
		uint32_t v = precap_prop(precap_gate_props[i].prop);

		if (v == ~0u || (v == precap_gate_props[i].v) == precap_gate_props[i].ne)
			return precap_gate_props[i].prop;
	}
	return 0;
}

uint32_t precap_gate(void)
{
	uint32_t g = precap_gate_n(PRECAP_SELECTED), mstat, tv, kind;

	if (g)
		return g;
	g = precap_gate_n(PRECAP_GATE_PROPS);
	if (g)
		return g;
	mstat = fovea_rd32(FW_LV_MOVIE_STAT);
	if (mstat - 15u < 5u || precap_prop(PRECAP_PROP_MOVIE) == 1u)
		return PRECAP_GATE_MOVIE;
	tv = precap_prop(PRECAP_PROP_TV);
	if (tv == ~0u || tv == PRECAP_TV_BULB || tv == PRECAP_TV_COMPOSITE)
		return PRECAP_GATE_TV;
	kind = fovea_rd16(FW_SEQ_KIND);
	if (kind != PRECAP_SEQ_NONE && kind != PRECAP_SEQ_BASE)
		return PRECAP_GATE_KIND;
	return 0;
}

extern uint32_t fw_key_read(uint32_t key);

static void precap_keys_read(struct precap_keys *k)
{
	/*
	 * E140 0x60116927(257) reads the hardware scan bitmap untouched by
	 * FW_KEY_INJECT (0 = pressed, active-low); 0x61F9F2BC bit 1 is the
	 * UI-consumed S2 state (reflecting synthetic S2 inject), and
	 * 0xA272BD31 is physical S1.
	 */
	k->shadow = (uint8_t)(fw_key_read(257u) == 0u ? 1u : 0u);
	k->snap = (uint8_t)((fovea_rd8(FW_KEY_SNAP) >> 1) & 1u);
	k->k0 = fovea_rd8(FW_KEY_STATE1);
}

static int precap_real_full(void)
{
	return precap.k.shadow != 0;
}

static int precap_snap_full(void)
{
	return precap.k.snap != 0;
}

static int precap_half_down(void)
{
	return precap.k.k0 != 0;
}

static int precap_seq_ok(uint32_t s)
{
	return fovea_dram_ptr(s, 4) && s == fovea_rd32(FW_SEQ_BASE);
}

/*
 * Silent Sequential on E140 (FW_SEQ_FLAGS & 0x10000) does not use the "taking"
 * list at mgr+0x118. Each frame arrives as TakePicContinueReq, which makes a new
 * TakeBuff straight in state TAKED_PIC (0x60827B20), stores it in seq+0x250 and
 * hands it to the RecordController (0x6094870E). So a held frame is a TakeBuff
 * that was made but not handed over; this file keeps its own list of them.
 */
static void precap_fail(uint32_t fail)
{
	if (!precap.fail)
		precap.fail = (uint8_t)fail;
}

static int precap_live(uint32_t s)
{
	uint32_t flags = fovea_rd32(FW_SEQ_FLAGS);

	return precap.ring && precap_seq_ok(s) &&
	       fovea_dram_ptr(fovea_rd32(s + PRECAP_O_MGR), 4) &&
	       (flags & PRECAP_SILENT) && !(flags & PRECAP_SKIP_ANY);
}

static uint32_t precap_mode_now(void)
{
	if (precap.commit)
		return PRECAP_M_COMMIT;
	if (precap.failed || precap.fail || precap.c.st == PRECAP_C_STOP ||
	    precap.c.st == PRECAP_C_ABORT)
		return PRECAP_M_CANCEL;
	return PRECAP_M_HOLD;
}

/* A finished frame that is still ours: right handle, right manager, TAKED_PIC. */
static int precap_buf_ok(uint32_t mgr, uint32_t buf, uint32_t id)
{
	return fovea_dram_ptr(buf, 4) && id - 1u < PRECAP_HT_N - 1u &&
	       fovea_rd32(buf + PRECAP_B_HID) == id &&
	       fovea_rd32(buf + PRECAP_B_MGR) == mgr &&
	       (fovea_rd32(buf + PRECAP_B_STATE) & 15u) == PRECAP_B_TAKED;
}

/* Takes the oldest frame out of the list. Returns 0 when it is no longer valid. */
static uint32_t precap_pop(uint32_t mgr)
{
	uint32_t buf = precap.ring_buf[0], id = precap.ring_id[0];

	precap.h--;
	for (uint32_t i = 0; i < precap.h; i++) {
		precap.ring_buf[i] = precap.ring_buf[i + 1u];
		precap.ring_id[i] = precap.ring_id[i + 1u];
	}
	return precap_buf_ok(mgr, buf, id) ? buf : 0;
}

/* Frees the oldest frames unsaved, the way stock drops a no-record frame (0x60932C3A). */
static void precap_trim(uint32_t s, uint32_t mgr, uint32_t target)
{
	while (precap.h > target) {
		uint32_t buf = precap_pop(mgr);

		if (!buf) {
			precap_fail(PRECAP_F_BAD);
			continue;
		}
		fw_buf_free((void *)mgr, (void *)buf);
		if (fovea_rd32(s + PRECAP_O_BUF) == buf)
			*(volatile uint32_t *)(s + PRECAP_O_BUF) = 0;
		precap.gone++;
	}
}

/* Hands every held frame to the RecordController, oldest first. */
static void precap_commit_all(uint32_t s, uint32_t mgr)
{
	while (precap.h) {
		uint32_t buf = precap_pop(mgr);

		if (!buf) {
			precap_fail(PRECAP_F_REC);
			continue;
		}
		*(volatile uint32_t *)(s + PRECAP_O_BUF) = buf;
		fw_seq_send_record((void *)s);
		precap.committed++;
	}
}

/* Empties the list: saved after a full press, otherwise freed. */
static void precap_settle(uint32_t s)
{
	uint32_t mgr;

	if (!precap.h)
		return;
	mgr = precap_seq_ok(s) ? fovea_rd32(s + PRECAP_O_MGR) : 0;
	if (!fovea_dram_ptr(mgr, 4)) {
		precap_fail(PRECAP_F_HELD);
		return;
	}
	if (precap.commit)
		precap_commit_all(s, mgr);
	else
		precap_trim(s, mgr, 0);
}

/*
 * Free picture buffers in the pool this frame came from (0x603E86D4 / 0x603EA1A3:
 * +20 = free, +24 = total). In the full-size pool the camera can set some aside:
 * 9 of 20 with an ART look, 3 for high ISO (0x60537B8C, 0x603E92E2). Those still count
 * as free there but are never handed out (0x603EAE34: +64 used, +88 set aside, 6 words
 * each), so they are taken off here. Read only; ~0 when it cannot be told.
 */
static uint32_t precap_pool_free(uint32_t id)
{
	uint32_t pool = fovea_rd16(FW_TAKE_HANDLES + PRECAP_HT_SIZE * id + PRECAP_HT_IMG) >> 8;
	uint32_t p, n;

	if (pool >= FW_IMG_POOLS)
		return ~0u;
	p = fovea_rd32(FW_IMG_POOL_TABLE + 8u * pool + 4u);
	if (!fovea_dram_ptr(p, 4))
		return ~0u;
	n = fovea_rd16(p + 20u);
	if (n > fovea_rd16(p + 24u))
		return ~0u;
	if (fovea_rd32(p) != FW_IMG_POOL_SHARED)
		return n;
	for (uint32_t i = 0; i < 6u; i++)
		for (uint32_t w = fovea_rd32(p + 88u + 4u * i) & ~fovea_rd32(p + 64u + 4u * i); w && n; w &= w - 1u)
			n--;
	return n;
}

/*
 * Full press let go and enough frames saved since it: the frames still coming out of
 * the camera's pipeline are dropped, the same way as after a cancelled half-press.
 */
static int precap_after_done(uint32_t s)
{
	return precap_live(s) && precap.commit && precap.c.real_down &&
	       !precap_real_full() && precap.c.live >= PRECAP_AFTER;
}

static void precap_cont_req_do(void *seq, void *msg)
{
	uint32_t s = (uint32_t)seq, mode = precap_mode_now(), mgr, rec, id, buf, target;
	int done;

	if (mode == PRECAP_M_COMMIT)
		precap_settle(s);
	done = precap_after_done(s);
	if (!precap_live(s) || (mode == PRECAP_M_COMMIT && !done)) {
		precap.mode = (uint8_t)mode;
		precap_settle(s);
		if (precap.c.live < 255u)
			precap.c.live++;
		precap.kept++;
		fw_orig_seq_cont_req(seq, msg);
		return;
	}
	precap.mode = (uint8_t)mode;
	mgr = fovea_rd32(s + PRECAP_O_MGR);
	id = fovea_rd32((uint32_t)msg + PRECAP_MSG_HID);
	rec = fovea_rd32(s + PRECAP_O_RECCTL);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = 0;
	fw_orig_seq_cont_req(seq, msg);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = rec;
	buf = fovea_rd32(s + PRECAP_O_BUF);
	/* Stock drops the frame itself on an error; then there is nothing to hold. */
	if (!precap_buf_ok(mgr, buf, id))
		return;
	precap.ring_buf[precap.h] = buf;
	precap.ring_id[precap.h] = (uint8_t)id;
	precap.h++;
	precap.holds++;
	if (done) {
		precap_trim(s, mgr, 0);
		return;
	}
	mode = precap_mode_now();
	if (mode == PRECAP_M_COMMIT) {
		precap.mode = PRECAP_M_COMMIT;
		precap_commit_all(s, mgr);
		return;
	}
	target = mode == PRECAP_M_CANCEL ? 0 : PRECAP_N;
	if (target) {
		uint32_t nfree = precap_pool_free(id), over = 0;

		if (nfree < PRECAP_POOL_MIN)
			over = PRECAP_POOL_MIN - nfree;
		else if (!fw_take_free())
			over = 1;
		if (over && precap.h - over < target)
			target = precap.h > over ? precap.h - over : 1u;
		else if (over && precap.h <= over)
			target = 1u;
	}
	precap_trim(s, mgr, target);
}

void precap_cont_req(void *seq, void *msg)
{
	precap.depth++;
	precap_cont_req_do(seq, msg);
	precap.depth--;
}

unsigned int precap_frame_done(void *seq)
{
	return fw_orig_seq_frame_done(seq);
}

/* The single-frame handlers also end in 0x6094870E: keep it quiet while holding. */
static void precap_done_quiet(void *seq, void (*orig)(void *))
{
	uint32_t s = (uint32_t)seq, rec;

	/* No current frame during a save: the last one was dropped, so nothing to hand over. */
	if (!precap_live(s) ||
	    (precap_mode_now() == PRECAP_M_COMMIT && !precap.h &&
	     fovea_rd32(s + PRECAP_O_BUF))) {
		orig(seq);
		return;
	}
	precap.depth++;
	rec = fovea_rd32(s + PRECAP_O_RECCTL);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = 0;
	orig(seq);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = rec;
	precap.depth--;
}

void precap_tkpc_done(void *seq)
{
	precap_done_quiet(seq, fw_orig_seq_tkpc_done);
}

void precap_tkp_done(void *seq)
{
	precap_done_quiet(seq, fw_orig_seq_tkp_done);
}

void precap_take_fail(void *seq)
{
	precap.depth++;
	precap_settle((uint32_t)seq);
	precap.depth--;
	fw_orig_seq_take_fail(seq);
}

void precap_take_end(void *seq)
{
	precap.depth++;
	precap_settle((uint32_t)seq);
	fw_orig_seq_take_end(seq);
	precap.tends++;
	precap.depth--;
}

static void precap_enter(enum precap_cst cst, uint32_t t)
{
	precap.c.st = (uint8_t)cst;
	precap.c.st_t = t;
	if (cst != PRECAP_C_IDLE)
		return;
	precap.c.need_up = 1;
	precap.ring = 0;
	precap.commit = 0;
}

static void precap_failsafe(uint32_t fail)
{
	/* Stays armed so that held frames are still freed; precap_restore() disarms. */
	precap_fail(fail);
	precap.last_fail = (uint8_t)fail;
	precap.failed = 1;
}

static void precap_burst_start(void)
{
	precap.b.on = 1;
	precap.b.ring = precap.ring;
}

static void precap_burst_end(uint32_t t)
{
	precap.b.on = 0;
	if (!precap.b.ring)
		return;
	precap.check = 1;
	precap.check_t = t;
}

static void precap_back_check(uint32_t t)
{
	if (!precap.check || precap.b.on)
		return;
	if (precap.h) {
		if (t - precap.check_t < PRECAP_BACK_MS)
			return;
		precap_failsafe(PRECAP_F_HELD);
	}
	precap.check = 0;
}

static void precap_ring_start(void)
{
	precap.mode = PRECAP_M_HOLD;
	precap.kept = precap.gone = precap.committed = 0;
	precap.commit = 0;
	precap.c.tend0 = precap.tends;
	precap.c.holds0 = precap.holds;
	precap.ring = 1;
}

static int precap_inject(uint32_t level)
{
	return fw_ui_key_inject_level(PRECAP_KEY_FULL, level) ? 1 : 0;
}

static int precap_release(uint32_t t)
{
	int r = precap_inject(PRECAP_LVL_RELEASE);

	if (r)
		return r;
	precap.c.rel_ours = 1;
	precap.c.rel_t = t;
	precap.c.sync = 1;
	return 0;
}

/*
 * Key task, just before the camera hears "half-press let go". The sequencer keeps the
 * last key event: if our own full-press release came after it, the camera would think
 * the button is still half-pressed ("-- HALF(2OFF)", 0x60943A35) and lock play and menu.
 * So send the full-press release first, the order stock uses too (0x601172C6).
 */
void precap_half_up(void)
{
	if ((precap.c.st != PRECAP_C_RUN && precap.c.st != PRECAP_C_ABORT) ||
	    precap.c.real_down || precap.c.rel_ours)
		return;
	precap.c.rel_ours = 1;
	precap_inject(PRECAP_LVL_RELEASE);
}

static void precap_sync_check(uint32_t t)
{
	if (!precap.c.sync)
		return;
	if (precap.k.snap == precap.k.shadow) {
		precap.c.sync = 0;
		return;
	}
	if (t - precap.c.rel_t <= PRECAP_SYNC_MS)
		return;
	precap.c.sync = 0;
	precap_failsafe(PRECAP_F_K_SYNC);
}

static int precap_ready(void)
{
	return precap.installed && precap.armed && !precap.failed && precap.want;
}

static void precap_idle(uint32_t t)
{
	if (precap.c.need_up) {
		if (!precap_half_down() && !precap_real_full())
			precap.c.need_up = 0;
		return;
	}
	if (!precap_half_down() || precap_real_full() || precap_snap_full())
		return;
	if (!precap_ready() || precap_gate()) {
		precap.c.need_up = 1;
		return;
	}
	precap.c.take1 = precap.c.rel_ours = 0;
	precap.c.commits = 0;
	precap_enter(PRECAP_C_WAIT, t);
}

static void precap_wait(uint32_t t)
{
	int r;

	if (!precap_half_down()) {
		precap_enter(PRECAP_C_IDLE, t);
		return;
	}
	if (precap_real_full()) {
		precap_enter(PRECAP_C_PASS, t);
		return;
	}
	if (!precap_ready() || precap_gate()) {
		precap_enter(PRECAP_C_IDLE, t);
		return;
	}
	if (!precap.c.rdy || t - precap.c.rdy_t < PRECAP_READY_MS ||
	    fovea_rd16(FW_TAKE_STATE) != PRECAP_ST_TRIG2WAIT)
		return;
	if (precap.h) {
		precap_failsafe(PRECAP_F_K_BEFORE);
		return;
	}
	precap_ring_start();
	precap.c.inj_t = t;
	precap.c.real_down = precap.c.live = 0;
	precap_enter(PRECAP_C_RUN, t);
	r = precap_inject(PRECAP_LVL_PRESS);
	if (r) {
		precap_enter(PRECAP_C_IDLE, t);
		if (r > 0)
			precap_failsafe(PRECAP_F_K_PRESS);
	}
}

static void precap_pass_st(uint32_t t)
{
	if (!precap_half_down() && !precap_real_full())
		precap_enter(PRECAP_C_IDLE, t);
}

static void precap_commit_set(void)
{
	precap.commit = 1;
	precap.c.commits++;
}

static void precap_run(uint32_t t)
{
	int r;

	if (precap.holds != precap.c.holds0)
		precap.c.take1 = 1;
	if (!precap.c.take1 && t - precap.c.inj_t > PRECAP_TAKE1_MS) {
		precap_failsafe(PRECAP_F_K_TAKE1);
		precap_enter(PRECAP_C_ABORT, t);
		return;
	}
	if (!precap.c.real_down && precap_real_full()) {
		precap.c.real_down = 1;
		precap_commit_set();
	}
	if (precap.c.real_down && !precap_real_full()) {
		precap_enter(PRECAP_C_STOP, t);
		return;
	}
	if (!precap_half_down()) {
		/* Normally precap_half_up() has already sent the release. */
		if (precap.c.rel_ours && !precap_snap_full()) {
			precap_enter(PRECAP_C_STOP, t);
			return;
		}
		r = precap_release(t);
		if (r > 0)
			precap_failsafe(PRECAP_F_K_RELEASE);
		if (r >= 0)
			precap_enter(PRECAP_C_STOP, t);
		return;
	}
	if (!precap.c.real_down && (!precap_ready() || precap_gate())) {
		r = precap_release(t);
		if (r > 0)
			precap_failsafe(PRECAP_F_K_RELEASE);
		if (r >= 0)
			precap_enter(PRECAP_C_STOP, t);
	}
}

static void precap_abort(uint32_t t)
{
	if (!precap_real_full() && precap_snap_full()) {
		int r = precap_release(t);

		if (r > 0)
			precap_failsafe(PRECAP_F_K_RELEASE);
		if (r < 0)
			return;
	}
	precap_enter(PRECAP_C_STOP, t);
}

static void precap_stop(uint32_t t)
{
	if (precap.tends != precap.c.tend0 && !precap.h) {
		precap_enter(PRECAP_C_IDLE, t);
		return;
	}
	if (t - precap.c.st_t > PRECAP_END_MS) {
		if (precap.h)
			precap_failsafe(PRECAP_F_K_END);
		precap_enter(PRECAP_C_IDLE, t);
	}
}

static void precap_ctl(uint32_t t)
{
	precap_sync_check(t);
	switch (precap.c.st) {
	case PRECAP_C_IDLE: precap_idle(t); break;
	case PRECAP_C_WAIT: precap_wait(t); break;
	case PRECAP_C_PASS: precap_pass_st(t); break;
	case PRECAP_C_RUN:  precap_run(t); break;
	case PRECAP_C_ABORT: precap_abort(t); break;
	case PRECAP_C_STOP: precap_stop(t); break;
	}
}

static void precap_ctl_state(uint32_t s, uint32_t t)
{
	precap.c.rdy = (s == PRECAP_ST_TRIG2WAIT);
	if (precap.c.rdy)
		precap.c.rdy_t = t;
	if (precap.c.st != PRECAP_C_RUN)
		return;
	if (s == PRECAP_ST_HSTAKE1)
		precap.c.take1 = 1;
	if (s == PRECAP_ST_HSEND) {
		if (precap_real_full() && !precap.commit)
			precap_commit_set();
		if (precap.c.commits && !precap_real_full()) {
			precap_enter(PRECAP_C_STOP, t);
			return;
		}
		precap.c.rel_t = t;
		precap.c.sync = 1;
		precap_enter(PRECAP_C_ABORT, t);
	}
}

static void precap_state_entered(uint32_t s, uint32_t t)
{
	if (s == PRECAP_ST_STLTAKE || s == PRECAP_ST_HSTAKE1) {
		if (!precap.b.on)
			precap_burst_start();
	}
	if ((s == PRECAP_ST_STLEND2 || s < PRECAP_ST_STLRDY1) && precap.b.on)
		precap_burst_end(t);
	precap_ctl_state(s, t);
}

static void precap_keys_poll(void)
{
	struct precap_keys k, k2;

	precap_keys_read(&k);
	precap_keys_read(&k2);
	if (k.shadow == k2.shadow && k.snap == k2.snap && k.k0 == k2.k0)
		precap.k = k;
}

static void precap_hist(uint32_t t)
{
	uint32_t wr = fovea_rd32(FW_TAKE_HIST_IDX) & 1023u;

	while (precap.hrd != wr) {
		/* FW_TAKE_HIST_BUF (0x622351DE) is 2-byte aligned on E140: read byte + u16 (matching 0x6020b6d7) */
		uint32_t entry = FW_TAKE_HIST_BUF + 4u * precap.hrd;
		uint32_t kind = fovea_rd8(entry);
		uint32_t val = fovea_rd16(entry + 2u);

		if (kind == 64u)
			precap_state_entered(val, t);
		precap.hrd = (precap.hrd + 1u) & 1023u;
	}
}

static void precap_fail_poll(void)
{
	if (precap.fail && !precap.failed)
		precap_failsafe(precap.fail);
}

/* Vtable slots are statically hooked in flash (0x100) so there are zero runtime writes into loaded image RAM. */
static void precap_slot_watch(void)
{
	if (!precap.installed)
		return;
	for (unsigned int i = 0; i < PRECAP_SLOTS; i++) {
		uint32_t w = fovea_rd32(precap_slots[i].address);

		if (w == (uint32_t)precap_slots[i].ours)
			continue;
		precap_failsafe(PRECAP_F_SLOT);
		precap.current[i] = 0;
	}
}

static int precap_quiet(void)
{
	return !precap.h && !precap.ring && !precap.depth &&
	       (precap.c.st == PRECAP_C_IDLE || precap.c.st == PRECAP_C_PASS ||
		precap.c.st == PRECAP_C_WAIT) &&
	       !fovea_rd16(FW_TAKE_STATE) && !fovea_rd16(FW_SEQ_INFLIGHT) &&
	       !fovea_rd8(FW_SHOOTING);
}

static void precap_restore(void)
{
	precap.armed = 0;
	for (unsigned int i = 0; i < PRECAP_SLOTS; i++)
		precap.current[i] = 0;
	precap.installed = 0;
	precap_plan = 0;
}

static void precap_install(void)
{
	int hooked = 1;

	/* Section 5 (bit 4) holds Base vtable and wrapped routines on E140 */
	if (!(fovea_rd8(FW_SECTION_LOADED) & 0x10u))
		return;
	for (unsigned int i = 0; i < PRECAP_SLOTS; i++)
		hooked &= (fovea_rd32(precap_slots[i].address) == (uint32_t)precap_slots[i].ours);
	if (!hooked) {
		precap_failsafe(PRECAP_F_INSTALL);
		return;
	}
	for (unsigned int i = 0; i < PRECAP_SLOTS; i++)
		precap.current[i] = (uint32_t)precap_slots[i].ours;
	precap_plan = 1;
	precap.fail = PRECAP_F_NONE;
	precap.installed = 1;
	precap.armed = 1;
}

static void precap_slots_poll(void)
{
	int selected = !precap_gate_n(PRECAP_SELECTED);

	if (precap.offs != precap.offs_seen && !precap.installed && precap.c.st == PRECAP_C_IDLE) {
		precap.offs_seen = precap.offs;
		precap.failed = 0;
		precap.fail = PRECAP_F_NONE;
	}
	if (!precap_quiet())
		return;
	if (precap.installed && (!precap.want || !selected || precap.failed)) {
		precap_restore();
		return;
	}
	if (!precap.installed && precap.want && selected && !precap.failed)
		precap_install();
}

static uint32_t precap_clock(void)
{
	uint32_t now = FOVEA_TIMER_NOW();

	precap.us += FOVEA_TIMER_ELAPSED(precap.t_last, now);
	precap.t_last = now;
	precap.ms += precap.us / 1000u;
	precap.us %= 1000u;
	return precap.ms;
}

static void precap_badge_update(void)
{
	uint8_t st = 0;

	if (precap.want) {
		if (precap.failed)
			st = PC_ERROR;
		else if (precap_gate())
			st = PC_NOT_READY;
		else
			st = PC_READY;
	}
	*(volatile uint8_t *)FW_PRECAP_BADGE_AT = st;
}

static void precap_poll(void)
{
	uint32_t t = precap_clock();

	precap.nr = precap_prop(PRECAP_PROP_NR);
	precap_keys_poll();
	precap_hist(t);
	precap_back_check(t);
	precap_slot_watch();
	precap_fail_poll();
	precap_ctl(t);
	precap_slots_poll();
	precap_badge_update();
}

void precap_main(void)
{
	precap.t_last = FOVEA_TIMER_NOW();
	precap.hrd = (uint16_t)(fovea_rd32(FW_TAKE_HIST_IDX) & 1023u);
	precap.c.need_up = 1;
	for (;;) {
		precap_poll();
		fovea_task_sleep(PRECAP_POLL_MS);
	}
}

static int precap_start(void)
{
	void *stack;

	if (precap.task > 0)
		return 0;
	stack = fw_malloc(PRECAP_STACK);
	if (!stack)
		return -1;
	precap.task = (uint32_t)fw_precap_task(stack, PRECAP_STACK, PRECAP_PRIO);
	if ((int)precap.task > 0)
		return 0;
	fw_free(stack);
	precap.task = 0;
	return -1;
}

void pc_toggle(void)
{
	if (FOVEA_CORE_ID() != 0)
		return;
	if (precap.want) {
		precap.offs++;
		precap.want = 0;
	} else if (precap_start()) {
		precap.last_fail = PRECAP_F_TASK;
	} else {
		precap.last_fail = PRECAP_F_NONE;
		precap.want = 1;
	}
	precap_badge_update();
}

uint32_t pc_sign(char *text)
{
	uint32_t e = precap.last_fail, sign;

	if (!precap.want)
		sign = PC_NONE;
	else if (precap.failed)
		sign = PC_ERROR;
	else
		sign = precap_gate() ? PC_NOT_READY : PC_READY;
	*text++ = '(';
	if (sign == PC_ERROR || (!precap.want && e == PRECAP_F_TASK)) {
		*text++ = 'E';
		*text++ = (char)('0' + e / 10u);
		*text++ = (char)('0' + e % 10u);
	} else {
		*text++ = 'O';
		if (precap.want) {
			*text++ = 'n';
		} else {
			*text++ = 'f';
			*text++ = 'f';
		}
	}
	*text++ = ')';
	*text = 0;
	return sign;
}
