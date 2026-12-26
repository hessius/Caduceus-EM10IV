#include "fovea_port.h"

#define PRECAP_N                5u
#define PRECAP_DEEP             8u
#define PRECAP_POLL_MS          10u
#define PRECAP_STACK            4096u
#define PRECAP_PRIO             55u
#define PRECAP_READY_MS         100u
#define PRECAP_TAKE1_MS         1000u
#define PRECAP_END_MS           2000u
#define PRECAP_SYNC_MS          500u
#define PRECAP_STALL_MS         2000u
#define PRECAP_BACK_COMMIT_MS   10000u
#define PRECAP_BACK_CANCEL_MS   2000u

/* E140 Base sequence & buffer manager offsets */
#define PRECAP_O_MGR            0x248u
#define PRECAP_O_SEND           0x250u
#define PRECAP_O_RV             0x1C4u
#define PRECAP_O_ST             0x1D0u
#define PRECAP_O_PEND           0x1CCu
#define PRECAP_O_D4             0xD4u
#define PRECAP_O_RECCTL         0x2A8u
#define PRECAP_O_C8             0x11Cu
#define PRECAP_O_BUF            0x250u
#define PRECAP_O_SHOTS          0xA0u
#define PRECAP_O_CCNT           0xA2u

#define PRECAP_M_LIST1          0x118u
#define PRECAP_B_NEXT1          0x18u
#define PRECAP_B_STATE          0x38u
#define PRECAP_B_TAKEN          3u
#define PRECAP_B_HID            0xCu
#define PRECAP_B_KIND           0x10u
#define PRECAP_B_REL            0x34u

#define PRECAP_S_N              0x0u
#define PRECAP_S_SLOTS          32u

#define PRECAP_HT_N             26u
#define PRECAP_HT_SIZE          24u
#define PRECAP_HT_BUSY          0x12u

/* E140 FW_SEQ_FLAGS bits */
#define PRECAP_SKIP             0x4000u
#define PRECAP_NO_PAINT         0x0100u
#define PRECAP_SKIP_ANY         (PRECAP_SKIP | 0x8000u | 0x0008u)

#define PRECAP_ST_STOP          0x40u
#define PRECAP_ST_RV            1u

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

#define PRECAP_DRIVE_H          3u
#define PRECAP_SHOCK_SILENT     2u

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
enum precap_kind { PRECAP_K_HOLD, PRECAP_K_COMMIT, PRECAP_K_FAIL };
enum precap_why {
	PRECAP_GO, PRECAP_P_OFF, PRECAP_P_RING, PRECAP_P_AFTER, PRECAP_P_MODE, PRECAP_P_NR,
	PRECAP_P_SEQ, PRECAP_P_MGR, PRECAP_P_IDLE, PRECAP_P_FLAGS, PRECAP_P_REC, PRECAP_P_SIDE,
};
enum precap_fail {
	PRECAP_F_NONE,
	PRECAP_F_FLAGS, PRECAP_F_HEAD, PRECAP_F_FREE, PRECAP_F_POOLS, PRECAP_F_STALL,
	PRECAP_F_STATE, PRECAP_F_HANDLE, PRECAP_F_SLOT, PRECAP_F_SIDE, PRECAP_F_WALK,
	PRECAP_F_BAD, PRECAP_F_DEEP, PRECAP_F_HELD, PRECAP_F_USED, PRECAP_F_FLAG,
	PRECAP_F_REC, PRECAP_F_PEND, PRECAP_F_PASS, PRECAP_F_INSTALL, PRECAP_F_K_PRESS,
	PRECAP_F_K_BEFORE, PRECAP_F_K_TAKE1, PRECAP_F_K_RELEASE, PRECAP_F_K_SYNC,
	PRECAP_F_K_END, PRECAP_F_K_STATE, PRECAP_F_K_RING, PRECAP_F_K_DRAIN, PRECAP_F_TASK,
};
enum precap_cres {
	PRECAP_C_OK, PRECAP_C_REC, PRECAP_C_FLAGS, PRECAP_C_HEAD, PRECAP_C_BUSY,
	PRECAP_C_STAYED, PRECAP_C_STATE, PRECAP_C_PEND, PRECAP_C_ORDER
};
enum { PRECAP_D_OK, PRECAP_D_BUSY, PRECAP_D_BAD };
enum precap_cst { PRECAP_C_IDLE, PRECAP_C_WAIT, PRECAP_C_PASS, PRECAP_C_RUN, PRECAP_C_STOP, PRECAP_C_ABORT };

struct precap_call {
	uint32_t head, cur, send, st, f0, f1;
	uint16_t s0, s1;
	uint8_t kind, why, fail, mode;
};

struct precap_keys {
	uint8_t shadow, snap, k0;
};

struct precap_burst {
	uint8_t on, ring, in_wait, wait_flag;
	uint32_t wait_t, holds0;
};

struct precap_ctl {
	uint8_t st, rdy, take1, real_down, rel_ours, sync, need_up;
	uint32_t st_t, rdy_t, inj_t, rel_t, tend0, commits;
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
};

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

static uint32_t precap_ht(uint32_t id)
{
	return FW_TAKE_HANDLES + PRECAP_HT_SIZE * id;
}

static uint32_t precap_pool_free_cnt(uint32_t cls)
{
	uint32_t total = fovea_rd32(FW_POOL_COUNT_TABLE + 4u * cls);
	uint32_t bmap = fovea_rd32(FW_POOL_BITMAP_TABLE + 4u * cls);
	uint32_t free_n = 0;

	for (uint32_t i = 0; i < total; i++) {
		if (!(fovea_rd32(bmap + 4u * (i >> 5)) & (1u << (i & 31u))))
			free_n++;
	}
	return free_n;
}

uint32_t precap_pools_full(void)
{
	for (uint32_t cls = 0; cls < 3u; cls++) {
		if (precap_pool_free_cnt(cls) != fovea_rd32(FW_POOL_COUNT_TABLE + 4u * cls))
			return 0;
	}
	return 1;
}

static uint32_t precap_handles_used(void)
{
	uint32_t n = 0;

	for (uint32_t i = 0; i < PRECAP_HT_N; i++)
		n += fovea_rd16(precap_ht(i)) != 0;
	return n;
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

static void precap_disarm(uint32_t fail)
{
	precap.armed = 0;
	if (!precap.fail)
		precap.fail = (uint8_t)fail;
}

static int precap_seq_ok(uint32_t s)
{
	return fovea_dram_ptr(s, 4) && s == fovea_rd32(FW_SEQ_BASE);
}

static int precap_buf_ok(uint32_t b)
{
	return fovea_dram_ptr(b, 4);
}

static uint32_t precap_walk(uint32_t mgr, uint32_t n)
{
	uint32_t b = fovea_rd32(mgr + PRECAP_M_LIST1), last = 0;

	for (uint32_t i = 0; i < n; i++) {
		if (!precap_buf_ok(b))
			return 0;
		last = b;
		b = fovea_rd32(b + PRECAP_B_NEXT1);
	}
	return last;
}

static uint32_t precap_head_id(uint32_t buf)
{
	uint32_t id;

	if (!precap_buf_ok(buf))
		return 0;
	id = fovea_rd32(buf + PRECAP_B_HID);
	if (id - 1u >= PRECAP_HT_N - 1u || fovea_rd8(buf + PRECAP_B_KIND) ||
	    !fovea_rd16(precap_ht(id)))
		return 0;
	return id;
}

static uint32_t precap_drop(uint32_t s, uint32_t mgr, struct precap_call *c)
{
	uint32_t buf = fovea_rd32(mgr + PRECAP_M_LIST1), id, x;

	id = precap_head_id(buf);
	if (!id)
		return PRECAP_D_BAD;
	x = fovea_rd16(precap_ht(id) + PRECAP_HT_BUSY);
	if (x == 1u)
		return PRECAP_D_BUSY;
	if (x)
		return PRECAP_D_BAD;
	fw_seq_discard_frame((void *)s, 1u, 0u);
	if (fovea_rd32(mgr + PRECAP_M_LIST1) == buf) {
		c->fail = PRECAP_F_FREE;
		return PRECAP_D_BAD;
	}
	precap.h--;
	precap.gone++;
	if (fovea_rd32(s + PRECAP_O_BUF) == buf)
		*(volatile uint32_t *)(s + PRECAP_O_BUF) = 0;
	if (fovea_rd16(precap_ht(id))) {
		c->fail = PRECAP_F_HANDLE;
		return PRECAP_D_BAD;
	}
	return PRECAP_D_OK;
}

static void precap_trim(uint32_t s, uint32_t mgr, uint32_t target, struct precap_call *c)
{
	while (precap.h > target) {
		uint32_t k = precap_drop(s, mgr, c);

		if (k == PRECAP_D_OK)
			continue;
		if (k == PRECAP_D_BUSY)
			return;
		if (!c->fail)
			c->fail = PRECAP_F_BAD;
		return;
	}
}

static void precap_flush(uint32_t s, struct precap_call *c)
{
	uint32_t mgr;

	if (!precap.h || !precap_seq_ok(s))
		return;
	mgr = fovea_rd32(s + PRECAP_O_MGR);
	if (!fovea_dram_ptr(mgr, 4) || !precap_walk(mgr, precap.h)) {
		c->fail = PRECAP_F_WALK;
		return;
	}
	precap_trim(s, mgr, 0, c);
	if (precap.h && !c->fail)
		c->fail = PRECAP_F_HELD;
}

static uint32_t precap_mode_next(struct precap_call *c)
{
	if (precap.mode == PRECAP_M_COMMIT || precap.mode == PRECAP_M_CANCEL)
		return precap.mode;
	if (precap.commit) {
		c->kind = PRECAP_K_COMMIT;
		return PRECAP_M_COMMIT;
	}
	if (precap.c.st == PRECAP_C_STOP || precap.c.st == PRECAP_C_ABORT)
		return PRECAP_M_CANCEL;
	return (c->st & PRECAP_ST_STOP) ? PRECAP_M_CANCEL : PRECAP_M_HOLD;
}

static uint32_t precap_check(uint32_t s, struct precap_call *c)
{
	if (!precap.armed)
		return PRECAP_P_OFF;
	if (!precap.ring)
		return PRECAP_P_RING;
	if (c->mode == PRECAP_M_COMMIT && c->kind != PRECAP_K_COMMIT)
		return PRECAP_P_AFTER;
	if (fovea_rd8(FW_TAKE_DRIVE) != PRECAP_DRIVE_H ||
	    fovea_rd8(FW_TAKE_SHOCK) != PRECAP_SHOCK_SILENT)
		return PRECAP_P_MODE;
	if (precap.nr != 0)
		return PRECAP_P_NR;
	if (!precap_seq_ok(s))
		return PRECAP_P_SEQ;
	if (!fovea_dram_ptr(fovea_rd32(s + PRECAP_O_MGR), 4))
		return PRECAP_P_MGR;
	if (c->kind == PRECAP_K_COMMIT)
		return PRECAP_GO;
	if (!fovea_rd16(FW_SEQ_INFLIGHT))
		return PRECAP_P_IDLE;
	if (fovea_rd32(FW_SEQ_FLAGS) & PRECAP_SKIP_ANY)
		return PRECAP_P_FLAGS;
	return PRECAP_GO;
}

static void precap_call_done(const struct precap_call *c)
{
	if (c->fail)
		precap_disarm(c->fail);
}

static uint32_t precap_record(uint32_t s, uint32_t mgr)
{
	uint32_t buf = fovea_rd32(mgr + PRECAP_M_LIST1), id = precap_head_id(buf);
	uint32_t p0, p1, next, res = PRECAP_C_OK;

	if (!id)
		return PRECAP_C_HEAD;
	if (fovea_rd16(precap_ht(id) + PRECAP_HT_BUSY))
		return PRECAP_C_BUSY;
	p0 = fovea_rd16(s + PRECAP_O_PEND);
	fw_seq_send_record((void *)s);
	p1 = fovea_rd16(s + PRECAP_O_PEND);
	next = fovea_rd32(mgr + PRECAP_M_LIST1);
	if (next == buf)
		res = PRECAP_C_STAYED;
	else if (p0 && p1 + 1u != p0)
		res = PRECAP_C_PEND;
	if (next != buf)
		precap.h--;
	if (res == PRECAP_C_OK)
		precap.committed++;
	return res;
}

static uint32_t precap_commit(uint32_t s, uint32_t mgr)
{
	if (!precap.h)
		return PRECAP_C_OK;
	if (fovea_rd32(FW_SEQ_FLAGS) & PRECAP_SKIP_ANY)
		return PRECAP_C_FLAGS;
	while (precap.h) {
		uint32_t k = precap_record(s, mgr);

		if (k != PRECAP_C_OK)
			return k;
	}
	return PRECAP_C_OK;
}

static void precap_e140_hold_housekeep(uint32_t s, int reset_shots)
{
	if (reset_shots) {
		*(volatile uint16_t *)(s + PRECAP_O_SHOTS) = 0u;
	} else {
		if (fovea_rd16(s + PRECAP_O_SHOTS) > 1u)
			*(volatile uint16_t *)(s + PRECAP_O_SHOTS) = 1u;
		*(volatile uint16_t *)(s + PRECAP_O_CCNT) = 0u;
	}
}

static int precap_suppress_ok(uint32_t s, const struct precap_call *c)
{
	return precap.armed && precap.ring && !precap.commit &&
	       c->mode != PRECAP_M_COMMIT && precap_seq_ok(s) &&
	       fovea_rd8(FW_TAKE_DRIVE) == PRECAP_DRIVE_H &&
	       fovea_rd8(FW_TAKE_SHOCK) == PRECAP_SHOCK_SILENT &&
	       precap.nr == 0 && !(fovea_rd32(FW_SEQ_FLAGS) & PRECAP_SKIP_ANY);
}

static void precap_commit_do(uint32_t s, uint32_t mgr, struct precap_call *c)
{
	precap.mode = PRECAP_M_COMMIT;
	if (precap_commit(s, mgr) != PRECAP_C_OK) {
		c->fail = PRECAP_F_REC;
		precap_trim(s, mgr, 0u, c);
	}
	if (precap.h && !c->fail)
		c->fail = PRECAP_F_HELD;
	precap_e140_hold_housekeep(s, 1);
	precap.kept++;
}

static unsigned int precap_commit_call(void *seq, uint32_t mgr, struct precap_call *c)
{
	unsigned int r;

	precap_commit_do((uint32_t)seq, mgr, c);
	r = fw_orig_seq_frame_done(seq);
	precap_call_done(c);
	return r;
}

static unsigned int precap_pass(void *seq, struct precap_call *c)
{
	unsigned int r;

	if (precap.h) {
		precap_flush((uint32_t)seq, c);
		if (!c->fail && c->why != PRECAP_P_OFF)
			c->fail = PRECAP_F_PASS;
	}
	if (c->why != PRECAP_P_IDLE || precap.commit || precap.mode == PRECAP_M_COMMIT)
		precap.kept++;
	r = fw_orig_seq_frame_done(seq);
	precap_call_done(c);
	return r;
}

static unsigned int precap_frame_done_cpu0(void *seq)
{
	uint32_t s = (uint32_t)seq, mgr = 0, target, inflight;
	struct precap_call c;
	unsigned int r;

	memset(&c, 0, sizeof(c));
	c.kind = PRECAP_K_HOLD;
	if (fovea_dram_ptr(s, 4))
		c.st = fovea_rd32(s + PRECAP_O_ST);
	c.mode = (uint8_t)precap_mode_next(&c);
	c.why = (uint8_t)precap_check(s, &c);
	if (c.why == PRECAP_GO)
		mgr = fovea_rd32(s + PRECAP_O_MGR);
	if (c.why != PRECAP_GO)
		return precap_pass(seq, &c);
	if (c.kind == PRECAP_K_COMMIT)
		return precap_commit_call(seq, mgr, &c);
	precap.mode = c.mode;
	inflight = fovea_rd16(FW_SEQ_INFLIGHT);
	target = (!inflight || c.mode == PRECAP_M_CANCEL) ? 0 : PRECAP_N;
	if (target && inflight == 1u && precap.h <= target && !fw_take_free())
		target = precap.h - 1u;
	precap_trim(s, mgr, target, &c);
	precap_e140_hold_housekeep(s, 0);
	r = fw_orig_seq_frame_done(seq);
	if (!c.fail && precap.h > PRECAP_DEEP)
		c.fail = PRECAP_F_DEEP;
	if (!c.fail && !target && precap.h && (!inflight || c.mode == PRECAP_M_CANCEL))
		c.fail = PRECAP_F_HELD;
	precap_call_done(&c);
	return r;
}

unsigned int precap_frame_done(void *seq)
{
	unsigned int r;

	if (FOVEA_CORE_ID() != 0)
		return fw_orig_seq_frame_done(seq);
	precap.depth++;
	r = precap_frame_done_cpu0(seq);
	precap.depth--;
	return r;
}

static void precap_cont_req_cpu0(void *seq, void *msg)
{
	uint32_t s = (uint32_t)seq, mgr = 0, rec_ctrl, target, inflight;
	struct precap_call c;

	memset(&c, 0, sizeof(c));
	c.kind = PRECAP_K_HOLD;
	if (fovea_dram_ptr(s, 4))
		c.st = fovea_rd32(s + PRECAP_O_ST);
	c.mode = (uint8_t)precap_mode_next(&c);
	c.why = (uint8_t)precap_check(s, &c);
	if (c.why == PRECAP_GO && c.kind == PRECAP_K_COMMIT) {
		mgr = fovea_rd32(s + PRECAP_O_MGR);
		precap_commit_do(s, mgr, &c);
		fw_orig_seq_cont_req(seq, msg);
		precap_call_done(&c);
		return;
	}
	if (!precap_suppress_ok(s, &c)) {
		if (precap.h && c.mode != PRECAP_M_COMMIT)
			precap_flush(s, &c);
		if (c.why != PRECAP_P_IDLE || precap.commit || precap.mode == PRECAP_M_COMMIT)
			precap.kept++;
		fw_orig_seq_cont_req(seq, msg);
		precap_call_done(&c);
		return;
	}
	precap.mode = c.mode;
	mgr = fovea_rd32(s + PRECAP_O_MGR);
	rec_ctrl = fovea_rd32(s + PRECAP_O_RECCTL);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = 0u;
	fw_orig_seq_cont_req(seq, msg);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = rec_ctrl;
	if (!fovea_dram_ptr(mgr, 4)) {
		c.fail = PRECAP_F_WALK;
		precap_call_done(&c);
		return;
	}
	c.cur = precap_walk(mgr, precap.h + 1u);
	if (!c.cur) {
		if (c.mode == PRECAP_M_CANCEL)
			precap_flush(s, &c);
		else
			c.fail = PRECAP_F_WALK;
		precap_call_done(&c);
		return;
	}
	precap.h++;
	precap.holds++;
	c.mode = (uint8_t)precap_mode_next(&c);
	if (c.kind == PRECAP_K_COMMIT) {
		precap_commit_do(s, mgr, &c);
		precap_call_done(&c);
		return;
	}
	precap.mode = c.mode;
	inflight = fovea_rd16(FW_SEQ_INFLIGHT);
	target = (!inflight || c.mode == PRECAP_M_CANCEL) ? 0 : PRECAP_N;
	if (target && inflight == 1u && precap.h <= target && !fw_take_free())
		target = precap.h - 1u;
	precap_trim(s, mgr, target, &c);
	if (!c.fail && precap.h > PRECAP_DEEP)
		c.fail = PRECAP_F_DEEP;
	if (!c.fail && !target && precap.h && (!inflight || c.mode == PRECAP_M_CANCEL))
		c.fail = PRECAP_F_HELD;
	precap_call_done(&c);
}

void precap_cont_req(void *seq, void *msg)
{
	if (FOVEA_CORE_ID() != 0) {
		fw_orig_seq_cont_req(seq, msg);
		return;
	}
	precap.depth++;
	precap_cont_req_cpu0(seq, msg);
	precap.depth--;
}

static void precap_done_suppress(void *seq, void (*orig)(void *))
{
	uint32_t s = (uint32_t)seq, mgr = 0, rec_ctrl;
	struct precap_call c;

	if (FOVEA_CORE_ID() != 0) {
		orig(seq);
		return;
	}
	precap.depth++;
	memset(&c, 0, sizeof(c));
	c.kind = PRECAP_K_HOLD;
	if (fovea_dram_ptr(s, 4))
		c.st = fovea_rd32(s + PRECAP_O_ST);
	c.mode = (uint8_t)precap_mode_next(&c);
	c.why = (uint8_t)precap_check(s, &c);
	if (c.why == PRECAP_GO && c.kind == PRECAP_K_COMMIT) {
		mgr = fovea_rd32(s + PRECAP_O_MGR);
		precap_commit_do(s, mgr, &c);
		orig(seq);
		precap_call_done(&c);
		precap.depth--;
		return;
	}
	if (!precap_suppress_ok(s, &c)) {
		if (precap.h && c.mode != PRECAP_M_COMMIT)
			precap_flush(s, &c);
		orig(seq);
		precap_call_done(&c);
		precap.depth--;
		return;
	}
	precap.mode = c.mode;
	rec_ctrl = fovea_rd32(s + PRECAP_O_RECCTL);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = 0u;
	orig(seq);
	*(volatile uint32_t *)(s + PRECAP_O_RECCTL) = rec_ctrl;
	precap_e140_hold_housekeep(s, 0);
	precap_call_done(&c);
	precap.depth--;
}

void precap_tkpc_done(void *seq)
{
	precap_done_suppress(seq, fw_orig_seq_tkpc_done);
}

void precap_tkp_done(void *seq)
{
	precap_done_suppress(seq, fw_orig_seq_tkp_done);
}

void precap_take_fail(void *seq)
{
	struct precap_call c;

	memset(&c, 0, sizeof(c));
	c.kind = PRECAP_K_FAIL;
	if (FOVEA_CORE_ID() != 0) {
		fw_orig_seq_take_fail(seq);
		return;
	}
	precap.depth++;
	precap_flush((uint32_t)seq, &c);
	fw_orig_seq_take_fail(seq);
	precap_call_done(&c);
	precap.depth--;
}

static int precap_paint_needed(uint32_t s, uint32_t sh)
{
	return precap_seq_ok(s) && !precap.kept && !precap.committed && precap.gone && !precap.h &&
	       sh == 1u && !(fovea_rd32(s + PRECAP_O_RV) & PRECAP_ST_RV) &&
	       !(fovea_rd32(FW_SEQ_FLAGS) & PRECAP_NO_PAINT);
}

void precap_take_end(void *seq)
{
	uint32_t s = (uint32_t)seq;
	struct precap_call c;

	if (FOVEA_CORE_ID() != 0) {
		fw_orig_seq_take_end(seq);
		return;
	}
	precap.depth++;
	memset(&c, 0, sizeof(c));
	c.kind = PRECAP_K_FAIL;
	if (precap.h && precap_seq_ok(s)) {
		uint32_t mgr = fovea_rd32(s + PRECAP_O_MGR);

		if ((precap.commit || precap.mode == PRECAP_M_COMMIT) &&
		    fovea_dram_ptr(mgr, 4))
			precap_commit_do(s, mgr, &c);
		else
			precap_flush(s, &c);
	}
	fw_orig_seq_take_end(seq);
	if (precap_paint_needed(s, fovea_rd8(FW_SHOOTING)))
		fw_seq_end_paint_black(seq);
	precap_call_done(&c);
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
	precap_disarm(fail);
	precap.last_fail = (uint8_t)fail;
	precap.failed = 1;
}

static void precap_burst_start(void)
{
	precap.b.on = 1;
	precap.b.ring = precap.ring;
	precap.b.holds0 = precap.holds;
}

static void precap_burst_end(uint32_t t)
{
	precap.b.on = 0;
	precap.b.in_wait = 0;
	if (!precap.b.ring)
		return;
	precap.check = 1;
	precap.check_t = t;
}

static int precap_state_ok(uint32_t s)
{
	return (s >= PRECAP_ST_HSTAKE1 && s <= PRECAP_ST_HSEND) || s == PRECAP_ST_TRIG2WAIT;
}

static int precap_holding(void)
{
	return precap.h || (precap.b.on && precap.b.holds0 != precap.holds);
}

static void precap_stall_check(uint32_t t)
{
	if (!precap.b.on || !precap.b.in_wait || precap.b.wait_flag || t - precap.b.wait_t < PRECAP_STALL_MS)
		return;
	if (precap_pool_free_cnt(0) || !precap_holding())
		return;
	precap.b.wait_flag = 1;
	precap_failsafe(PRECAP_F_STALL);
}

static void precap_back_check(uint32_t t)
{
	uint32_t s = fovea_rd32(FW_SEQ_BASE), sh = fovea_rd8(FW_SHOOTING), pend = ~0u, used;
	uint32_t wait = (precap.mode == PRECAP_M_CANCEL) ? PRECAP_BACK_CANCEL_MS : PRECAP_BACK_COMMIT_MS;

	if (!precap.check || precap.b.on)
		return;
	if (precap_seq_ok(s))
		pend = fovea_rd16(s + PRECAP_O_PEND);
	used = precap_handles_used();
	if (precap_pools_full() && !used && !precap.h && !sh && !pend) {
		precap.check = 0;
		return;
	}
	if (t - precap.check_t < wait)
		return;
	precap.check = 0;
	if (precap.h)
		precap_failsafe(PRECAP_F_HELD);
	else if (used)
		precap_failsafe(PRECAP_F_USED);
	else if (!precap_pools_full())
		precap_failsafe(PRECAP_F_POOLS);
	else if (sh)
		precap_failsafe(PRECAP_F_FLAG);
	else
		precap_failsafe(PRECAP_F_PEND);
}

static void precap_ring_start(void)
{
	precap.mode = PRECAP_M_HOLD;
	precap.kept = precap.gone = precap.committed = 0;
	precap.commit = 0;
	precap.c.tend0 = precap.tends;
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
	r = precap_inject(PRECAP_LVL_PRESS);
	if (r) {
		precap.ring = 0;
		if (r > 0)
			precap_failsafe(PRECAP_F_K_PRESS);
		return;
	}
	precap.c.inj_t = t;
	precap.c.real_down = 0;
	precap_enter(PRECAP_C_RUN, t);
}

static void precap_pass_st(uint32_t t)
{
	if (!precap_half_down() && !precap_real_full())
		precap_enter(PRECAP_C_IDLE, t);
}

static void precap_commit_set(void)
{
	uint32_t s = fovea_rd32(FW_SEQ_BASE);

	if (precap_seq_ok(s) && (fovea_rd32(s + PRECAP_O_ST) & PRECAP_ST_STOP))
		return;
	precap.commit = 1;
	precap.c.commits++;
}

static void precap_run(uint32_t t)
{
	int r;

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
		r = precap_release(t);
		if (r > 0)
			precap_failsafe(PRECAP_F_K_RELEASE);
		if (r >= 0)
			precap_enter(PRECAP_C_STOP, t);
		return;
	}
	if (!precap_ready() || precap_gate()) {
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
	uint32_t s = fovea_rd16(FW_TAKE_STATE);

	if (precap.c.rel_ours && precap.tends != precap.c.tend0 && !s && !precap.b.on) {
		precap_enter(PRECAP_C_IDLE, t);
		return;
	}
	if (t - precap.c.st_t > PRECAP_END_MS) {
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

static int precap_run_state(uint32_t s)
{
	return s == PRECAP_ST_TRIG2WAIT || s == PRECAP_ST_FCSTAKE || s == PRECAP_ST_STANDBY ||
	       s == PRECAP_ST_STLRDY1 || s == PRECAP_ST_STLRDY2 ||
	       (s >= PRECAP_ST_HSTAKE1 && s <= PRECAP_ST_HSRDY);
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
		if (precap.c.commits && !precap_real_full()) {
			precap_enter(PRECAP_C_STOP, t);
			return;
		}
		precap.c.rel_t = t;
		precap.c.sync = 1;
		precap_enter(PRECAP_C_ABORT, t);
		return;
	}
	if (!precap_run_state(s))
		precap_failsafe(PRECAP_F_K_STATE);
}

static void precap_state_entered(uint32_t s, uint32_t t)
{
	precap.b.in_wait = 0;
	if (precap_holding() && !precap_state_ok(s))
		precap_failsafe(PRECAP_F_STATE);
	if (s == PRECAP_ST_HSWAIT && precap.b.on) {
		precap.b.in_wait = 1;
		precap.b.wait_flag = 0;
		precap.b.wait_t = t;
	}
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

static void precap_commits(void)
{
	uint32_t g = precap.gone, c = precap.committed;
	(void)g;
	(void)c;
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
	precap_commits();
	precap_hist(t);
	precap_stall_check(t);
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
