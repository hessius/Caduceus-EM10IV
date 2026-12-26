#ifndef FOVEA_PORT_H
#define FOVEA_PORT_H

#include <stdint.h>

/* E140 v1.1 (OM-D E-M10 Mark IV) verified firmware addresses */

#define FW_PRECAP_STATE_AT      0xA2794800u
#define FW_PRECAP_BADGE_AT      0xA27948FCu
#define FW_PRECAP_PLAN_AT       0xA2794900u

#define FW_TIMER_NOW            0x9890014Cu
#define FOVEA_TIMER_MASK        0x3FFFFFFFu
#define FW_CORE_ID              0x8050u
#define FW_SECTION_LOADED       0xA272E474u

#define FW_PROP_OVERRIDE_VALID  0xA26FFA84u
#define FW_PROP_TABLE           0xA26FFA88u
#define FW_PROP_OVERRIDE        0xA2707A88u

#define FW_SEQ_BASE             0x61FACDD0u
#define FW_SEQ_BASE_VTABLE      0x60B3A6ECu
#define FW_SEQ_FLAGS            0x61FACD98u
#define FW_SEQ_KIND             0x61FACD9Cu
#define FW_SEQ_INFLIGHT         0x61FACD44u
#define FW_SEQ_ACTIVE_SHOTS     0x61FACDACu
#define FW_SHOOTING             0x61FACD10u

#define FW_KEY_STATE0           0xA272BD30u
#define FW_KEY_STATE1           0xA272BD31u
#define FW_KEY_SHADOW1          0xA272BD32u
#define FW_KEY_READ             0x60116927u
#define FW_KEY_SNAP             0x61F9F2BCu

#define FW_TAKE_STATE           0x62234E80u
#define FW_TAKE_HIST_IDX        0x622351D8u
#define FW_TAKE_HIST_CNT        0x622351DCu
#define FW_TAKE_HIST_BUF        0x622351DEu
#define FW_TAKE_HANDLES         0x6223D038u
#define FW_TAKE_DRIVE           0x6223D974u
#define FW_TAKE_SHOCK           0x6223DAE8u
#define FW_LV_MOVIE_STAT        0x61FA74FCu

#define FW_POOL_COUNT_TABLE     0x60026774u
#define FW_POOL_BITMAP_TABLE    0x60026794u

#define FW_IRQ_OFF              0x60054D97u
#define FW_IRQ_RESTORE          0x60054DC0u
#define FW_PSW_GET              0x60054DC7u

#define FW_MALLOC               0x60022782u
#define FW_FREE                 0x600227B4u
#define FW_TASK_SLEEP           0x60051A35u
#define FW_TASK_CREATE          0x60051D66u

#define FW_CACHE_LOCK           0x6006A932u
#define FW_DCACHE_FLUSH         0x60066593u
#define FW_CACHE_UNLOCK         0x6006A97Bu

#define FW_PROP_LOOKUP          0x6005D922u
#define FW_SEQ_DISCARD          0x6094C79Du
#define FW_SEQ_RECORD           0x6094C7C0u
#define FW_SEQ_SEND_REC         0x6094870Eu
#define FW_SEQ_PAINT_BLACK      0x6094145Eu
#define FW_KEY_INJECT           0x60116CAAu
#define FW_TAKE_FREE            0x602AA699u

#define FOVEA_DRAM_LO           0x60000000u
#define FOVEA_DRAM_HI           0xA4000000u

static inline uint8_t fovea_rd8(uint32_t addr)
{
	return *(volatile const uint8_t *)addr;
}

static inline uint16_t fovea_rd16(uint32_t addr)
{
	return *(volatile const uint16_t *)addr;
}

static inline uint32_t fovea_rd32(uint32_t addr)
{
	return *(volatile const uint32_t *)addr;
}

static inline int fovea_dram_ptr(uint32_t addr, uint32_t align)
{
	if (addr < FOVEA_DRAM_LO || addr >= FOVEA_DRAM_HI)
		return 0;
	return (addr & (align - 1u)) == 0;
}

static inline uint32_t FOVEA_CORE_ID(void)
{
	return *(volatile const uint32_t *)FW_CORE_ID;
}

static inline uint32_t FOVEA_TIMER_NOW(void)
{
	return FOVEA_TIMER_MASK - *(volatile const uint32_t *)FW_TIMER_NOW;
}

static inline uint32_t FOVEA_TIMER_ELAPSED(uint32_t prev, uint32_t now)
{
	return (now - prev) & FOVEA_TIMER_MASK;
}

/* Assembly adapters in glue.s */
void *fw_malloc(uint32_t size);
void fw_free(void *ptr);
void fovea_task_sleep(uint32_t ms);
int fw_precap_task(void *stack, uint32_t size, uint32_t prio);
void fovea_dcache_flush(void);

uint32_t fw_psw_get(void);
void fw_irq_disable_all(void);
void fw_irq_mask_restore(uint32_t psw);

uint32_t fbody_prop_obj(uint32_t id);
void fw_seq_discard_frame(void *seq, uint32_t flag, uint32_t handle);
void fw_seq_record_frame(void *seq);
void fw_seq_send_record(void *seq);
void fw_seq_end_paint_black(void *seq);
int fw_ui_key_inject_level(uint32_t key, uint32_t level);
uint32_t fw_take_free(void);

unsigned int fw_orig_seq_frame_done(void *seq);
void fw_orig_seq_take_fail(void *seq);
void fw_orig_seq_take_end(void *seq);
void fw_orig_seq_cont_req(void *seq, void *msg);
void fw_orig_seq_tkpc_done(void *seq);
void fw_orig_seq_tkp_done(void *seq);

extern const uint8_t seq_frame_done_cb[];
extern const uint8_t seq_take_fail_cb[];
extern const uint8_t seq_take_end_cb[];
extern const uint8_t seq_cont_req_cb[];
extern const uint8_t seq_tkpc_done_cb[];
extern const uint8_t seq_tkp_done_cb[];

#endif
