// Unit tests for ErgoKeeb rev4_1_trackball_dual 4-mode & per-layer trackball engine
#include <assert.h>
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "../trackball_scroll.h"
#include "../ergokeeb_webhid.h"

static int tests_passed = 0;

#define RUN_TEST(fn)                                    \
    do {                                                \
        fn();                                           \
        tests_passed++;                                 \
        printf("  [PASS] %s\n", #fn);                   \
    } while (0)

static ergokeeb_side_scroll_config_t default_cfg(void) {
    ergokeeb_side_scroll_config_t c = {
        .divisor_h              = 24.0f,
        .divisor_v              = 24.0f,
        .invert_h               = false,
        .invert_v               = true,
        .horizontal_enable      = true,
        .axis_lock              = false,
        .layer_overrides_enable = false,
    };
    memset(c.layer_modes, ERGOKEEB_TB_MODE_INHERIT, sizeof(c.layer_modes));
    return c;
}

static ergokeeb_dual_trackball_state_t default_state(void) {
    ergokeeb_dual_trackball_state_t s = {
        .left = {
            .accum_x             = 0.0f,
            .accum_y             = 0.0f,
            .base_mode           = ERGOKEEB_TB_MODE_SCROLL,
            .last_effective_mode = ERGOKEEB_TB_MODE_SCROLL,
        },
        .right = {
            .accum_x             = 0.0f,
            .accum_y             = 0.0f,
            .base_mode           = ERGOKEEB_TB_MODE_CURSOR,
            .last_effective_mode = ERGOKEEB_TB_MODE_CURSOR,
        },
        .snipe_active = false,
        .left_cpi     = 800,
        .right_cpi    = 1000,
        .snipe_cpi    = 400,
        .cpi_step     = 200,
    };
    return s;
}

static void test_left_scroll_zeros_cursor_and_preserves_right(void) {
    ergokeeb_side_scroll_config_t   lcfg  = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg  = default_cfg();
    ergokeeb_dual_trackball_state_t state = default_state();

    ergokeeb_trackball_deltas_t left  = {.x = 24, .y = 48, .h = 0, .v = 0, .buttons = 0x01};
    ergokeeb_trackball_deltas_t right = {.x = 15, .y = -10, .h = 0, .v = 0, .buttons = 0x02};

    ergokeeb_process_trackball_side(&state.left, &lcfg, &left, 0);
    ergokeeb_process_trackball_side(&state.right, &rcfg, &right, 0);
    ergokeeb_trackball_deltas_t combined = ergokeeb_combine_reports(left, right);

    assert(left.x == 0 && left.y == 0);
    assert(combined.x == 15 && combined.y == -10);
    assert(combined.h == 1);
    assert(combined.v == -2);
    assert(combined.buttons == 0x03);
}

static void test_fractional_accumulator_smoothness(void) {
    ergokeeb_side_scroll_config_t   cfg   = default_cfg();
    ergokeeb_dual_trackball_state_t state = default_state();

    ergokeeb_trackball_deltas_t d1 = {.x = 0, .y = 10};
    ergokeeb_process_trackball_side(&state.left, &cfg, &d1, 0);
    assert(d1.v == 0 && d1.x == 0 && d1.y == 0);

    ergokeeb_trackball_deltas_t d2 = {.x = 0, .y = 10};
    ergokeeb_process_trackball_side(&state.left, &cfg, &d2, 0);
    assert(d2.v == 0);

    ergokeeb_trackball_deltas_t d3 = {.x = 0, .y = 10};
    ergokeeb_process_trackball_side(&state.left, &cfg, &d3, 0);
    assert(d3.v == -1);
    assert(fabsf(state.left.accum_y - 0.25f) < 0.001f);

    ergokeeb_trackball_deltas_t d4 = {.x = 0, .y = 18};
    ergokeeb_process_trackball_side(&state.left, &cfg, &d4, 0);
    assert(d4.v == -1);
    assert(fabsf(state.left.accum_y) < 0.001f);
}

static void test_scroll_inversion_flags(void) {
    ergokeeb_side_scroll_config_t cfg  = default_cfg();
    cfg.invert_v                       = false;
    cfg.invert_h                       = true;
    ergokeeb_dual_trackball_state_t st = default_state();

    ergokeeb_trackball_deltas_t d = {.x = 24, .y = 24};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d, 0);
    assert(d.h == -1);
    assert(d.v == 1);
}

static void test_horizontal_scroll_disable(void) {
    ergokeeb_side_scroll_config_t cfg  = default_cfg();
    cfg.horizontal_enable              = false;
    ergokeeb_dual_trackball_state_t st = default_state();

    ergokeeb_trackball_deltas_t d = {.x = 96, .y = -24};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d, 0);
    assert(d.h == 0);
    assert(d.v == 1);
    assert(d.x == 0 && d.y == 0);
}

static void test_axis_lock_prevents_diagonal_drift(void) {
    ergokeeb_side_scroll_config_t cfg  = default_cfg();
    cfg.axis_lock                      = true;
    ergokeeb_dual_trackball_state_t st = default_state();

    ergokeeb_trackball_deltas_t d1 = {.x = 8, .y = 30};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d1, 0);
    assert(d1.v == -1);
    assert(d1.h == 0);
    assert(fabsf(st.left.accum_x) < 0.0001f);

    ergokeeb_side_reset_accum(&st.left);
    ergokeeb_trackball_deltas_t d2 = {.x = -30, .y = 5};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d2, 0);
    assert(d2.h == -1);
    assert(d2.v == 0);
    assert(fabsf(st.left.accum_y) < 0.0001f);
}

static void test_scroll_toggle_switches_to_cursor_mode(void) {
    ergokeeb_side_scroll_config_t   cfg = default_cfg();
    ergokeeb_dual_trackball_state_t st  = default_state();

    ergokeeb_trackball_deltas_t d1 = {.x = 12, .y = 12};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d1, 0);
    assert(st.left.accum_x > 0.0f && st.left.accum_y > 0.0f);

    ergokeeb_side_toggle_scroll(&st.left);
    assert(st.left.base_mode == ERGOKEEB_TB_MODE_CURSOR);
    assert(st.left.accum_x == 0.0f && st.left.accum_y == 0.0f);

    ergokeeb_trackball_deltas_t d2 = {.x = 15, .y = -20};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d2, 0);
    assert(d2.x == 15 && d2.y == -20);
    assert(d2.h == 0 && d2.v == 0);

    ergokeeb_side_toggle_scroll(&st.left);
    assert(st.left.base_mode == ERGOKEEB_TB_MODE_SCROLL);
}

static void test_both_cursor_and_scroll_mode(void) {
    ergokeeb_side_scroll_config_t   cfg = default_cfg();
    ergokeeb_dual_trackball_state_t st  = default_state();
    st.right.base_mode                  = ERGOKEEB_TB_MODE_BOTH;
    st.right.last_effective_mode        = ERGOKEEB_TB_MODE_BOTH;

    ergokeeb_trackball_deltas_t r = {.x = 24, .y = 48, .buttons = 0x01};
    ergokeeb_process_trackball_side(&st.right, &cfg, &r, 0);

    // Cursor preserved AND scroll emitted simultaneously
    assert(r.x == 24 && r.y == 48);
    assert(r.h == 1 && r.v == -2);
    assert(r.buttons == 0x01);
}

static void test_disabled_mode_blocks_motion_preserves_buttons(void) {
    ergokeeb_side_scroll_config_t   cfg = default_cfg();
    ergokeeb_dual_trackball_state_t st  = default_state();
    st.left.base_mode                   = ERGOKEEB_TB_MODE_DISABLED;
    st.left.last_effective_mode         = ERGOKEEB_TB_MODE_DISABLED;

    ergokeeb_trackball_deltas_t l = {.x = 50, .y = -50, .buttons = 0x04};
    ergokeeb_process_trackball_side(&st.left, &cfg, &l, 0);

    assert(l.x == 0 && l.y == 0 && l.h == 0 && l.v == 0);
    assert(l.buttons == 0x04);
}

static void test_per_layer_all_four_modes_on_right(void) {
    // Right default = CURSOR
    // L1 = SCROLL, L2 = DISABLED, L3 = BOTH, L4 = INHERIT (CURSOR)
    ergokeeb_side_scroll_config_t rcfg = default_cfg();
    rcfg.layer_overrides_enable        = true;
    rcfg.layer_modes[1]                = ERGOKEEB_TB_MODE_SCROLL;
    rcfg.layer_modes[2]                = ERGOKEEB_TB_MODE_DISABLED;
    rcfg.layer_modes[3]                = ERGOKEEB_TB_MODE_BOTH;

    ergokeeb_dual_trackball_state_t st = default_state();

    // L0 (inherit -> CURSOR)
    ergokeeb_trackball_deltas_t d0 = {.x = 24, .y = 24};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &d0, 0);
    assert(d0.x == 24 && d0.y == 24 && d0.h == 0 && d0.v == 0);

    // L1 (SCROLL)
    ergokeeb_trackball_deltas_t d1 = {.x = 24, .y = 48};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &d1, 1);
    assert(d1.x == 0 && d1.y == 0 && d1.h == 1 && d1.v == -2);

    // L2 (DISABLED)
    ergokeeb_trackball_deltas_t d2 = {.x = 30, .y = -30, .buttons = 0x01};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &d2, 2);
    assert(d2.x == 0 && d2.y == 0 && d2.h == 0 && d2.v == 0 && d2.buttons == 0x01);

    // L3 (BOTH)
    ergokeeb_trackball_deltas_t d3 = {.x = 24, .y = -24};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &d3, 3);
    assert(d3.x == 24 && d3.y == -24 && d3.h == 1 && d3.v == 1);

    // L4 (inherit -> CURSOR)
    ergokeeb_trackball_deltas_t d4 = {.x = 12, .y = -6};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &d4, 4);
    assert(d4.x == 12 && d4.y == -6 && d4.h == 0 && d4.v == 0);
}

static void test_per_layer_left_override_clears_accum_on_transition(void) {
    ergokeeb_side_scroll_config_t lcfg = default_cfg();
    lcfg.layer_overrides_enable        = true;
    lcfg.layer_modes[2]                = ERGOKEEB_TB_MODE_DISABLED;
    lcfg.layer_modes[4]                = ERGOKEEB_TB_MODE_CURSOR;

    ergokeeb_dual_trackball_state_t st = default_state();

    // Build fractional remainder on L0 (SCROLL)
    ergokeeb_trackball_deltas_t d0 = {.x = 0, .y = 18};
    ergokeeb_process_trackball_side(&st.left, &lcfg, &d0, 0);
    assert(st.left.accum_y > 0.7f);

    // Switch to L2 (DISABLED) -> accum resets
    ergokeeb_trackball_deltas_t d2 = {.x = 24, .y = 24};
    ergokeeb_process_trackball_side(&st.left, &lcfg, &d2, 2);
    assert(d2.x == 0 && d2.y == 0 && d2.h == 0 && d2.v == 0);
    assert(st.left.accum_y == 0.0f);

    // Switch to L4 (CURSOR)
    ergokeeb_trackball_deltas_t d4 = {.x = 11, .y = -7};
    ergokeeb_process_trackball_side(&st.left, &lcfg, &d4, 4);
    assert(d4.x == 11 && d4.y == -7 && d4.h == 0 && d4.v == 0);
}

static void test_both_sides_independent_modes_simultaneously(void) {
    ergokeeb_side_scroll_config_t lcfg = default_cfg();
    lcfg.divisor_v                     = 24.0f;
    lcfg.invert_v                      = true;

    ergokeeb_side_scroll_config_t rcfg = default_cfg();
    rcfg.divisor_v                     = 12.0f;
    rcfg.invert_v                      = false;
    rcfg.layer_overrides_enable        = true;
    rcfg.layer_modes[2]                = ERGOKEEB_TB_MODE_BOTH;

    ergokeeb_dual_trackball_state_t st = default_state();

    // L2: Left=SCROLL (h=+1,v=-1), Right=BOTH (x=10,y=36, h=0,v=+3)
    ergokeeb_trackball_deltas_t left  = {.x = 24, .y = 24};
    ergokeeb_trackball_deltas_t right = {.x = 10, .y = 36};

    ergokeeb_process_trackball_side(&st.left, &lcfg, &left, 2);
    ergokeeb_process_trackball_side(&st.right, &rcfg, &right, 2);
    ergokeeb_trackball_deltas_t combined = ergokeeb_combine_reports(left, right);

    assert(combined.x == 10 && combined.y == 36);
    assert(combined.h == 1 && combined.v == 2);
}

static void test_clamping_extreme_bursts(void) {
    ergokeeb_side_scroll_config_t cfg  = default_cfg();
    cfg.divisor_v                      = 1.0f;
    cfg.divisor_h                      = 1.0f;
    ergokeeb_dual_trackball_state_t st = default_state();

    ergokeeb_trackball_deltas_t left  = {.x = 300, .y = -300};
    ergokeeb_trackball_deltas_t right = {.x = 100, .y = 100};
    ergokeeb_process_trackball_side(&st.left, &cfg, &left, 0);
    ergokeeb_trackball_deltas_t combined = ergokeeb_combine_reports(left, right);

    assert(combined.h == 127);
    assert(combined.v == 127);
    assert(combined.x == 100 && combined.y == 100);
}

static void test_cpi_adjustment_and_snipe(void) {
    ergokeeb_dual_trackball_state_t state = default_state();

    assert(ergokeeb_cpi_adjust(&state, 200) == 1200);
    assert(state.right_cpi == 1200);
    assert(ergokeeb_cpi_adjust(&state, -5000) == 100);
    assert(ergokeeb_cpi_adjust(&state, 20000) == 16000);

    state.right_cpi    = 1000;
    state.snipe_active = true;
    assert(ergokeeb_cpi_adjust(&state, 200) == 400);
    assert(state.right_cpi == 1200);
}

static ergokeeb_eeprom_config_t g_mock_eeprom;
static int                      g_mock_apply_count = 0;
static int                      g_mock_save_count  = 0;
static uint8_t                  g_mock_layer       = 0;

static uint8_t mock_get_layer(void) { return g_mock_layer; }
static void    mock_apply_hw(void) { g_mock_apply_count++; }
static void    mock_save_ee(const ergokeeb_eeprom_config_t *cfg) {
    g_mock_eeprom = *cfg;
    g_mock_save_count++;
}
static void mock_load_defaults(ergokeeb_eeprom_config_t *cfg) {
    memset(cfg, 0, sizeof(*cfg));
    cfg->magic                 = ERGOKEEB_EEPROM_MAGIC;
    cfg->version               = ERGOKEEB_EEPROM_VERSION;
    cfg->left_default_mode     = ERGOKEEB_TB_MODE_SCROLL;
    cfg->right_default_mode    = ERGOKEEB_TB_MODE_CURSOR;
    cfg->left_cpi              = 800;
    cfg->right_cpi             = 1000;
    cfg->snipe_cpi             = 400;
    cfg->cpi_step              = 200;
    cfg->left_divisor_v        = 24;
    cfg->left_divisor_h        = 24;
    cfg->left_flags            = ERGOKEEB_SFLAG_INVERT_V | ERGOKEEB_SFLAG_HORIZ_ENABLE;
    cfg->right_divisor_v       = 24;
    cfg->right_divisor_h       = 24;
    cfg->right_flags           = ERGOKEEB_SFLAG_INVERT_V | ERGOKEEB_SFLAG_HORIZ_ENABLE;
    cfg->auto_mouse_flags      = ERGOKEEB_AMFLAG_ENABLED;
    cfg->auto_mouse_layer      = 4;
    cfg->auto_mouse_timeout_ms = 650;
    cfg->auto_mouse_threshold  = 10;
    memset(cfg->left_layer_modes, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_MAX_LAYERS);
    memset(cfg->right_layer_modes, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_MAX_LAYERS);
}

static void test_webhid_get_info_packet(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    g_mock_layer = 1;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };

    uint8_t pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(pkt, 32, &ctx) == true);
    assert(pkt[2] == EK_HID_OK);
    assert(pkt[3] == ERGOKEEB_HID_PROTOCOL_VERSION);
    assert(pkt[5] == 6);
    assert(pkt[6] == 1);
    assert(pkt[7] == ERGOKEEB_TB_MODE_SCROLL);
    assert(pkt[8] == ERGOKEEB_TB_MODE_CURSOR);
    assert(ergokeeb_read_u16_le(&pkt[11]) == 800);
    assert(ergokeeb_read_u16_le(&pkt[13]) == 1000);
    assert(memcmp(&pkt[15], "EKCorne TB", 10) == 0);
}

static void test_webhid_set_and_get_core_config_roundtrip(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    g_mock_apply_count = 0;
    g_mock_save_count  = 0;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };

    uint8_t set_pkt[32] = {0};
    set_pkt[0] = ERGOKEEB_HID_CMD_ID;
    set_pkt[1] = EK_HID_SET_CORE_CONFIG;
    set_pkt[3] = ERGOKEEB_TB_MODE_BOTH;     // left default
    set_pkt[4] = 1;                         // left layer overrides on
    set_pkt[5] = ERGOKEEB_TB_MODE_DISABLED; // right default
    set_pkt[6] = 1;                         // right layer overrides on
    ergokeeb_write_u16_le(&set_pkt[7], 1200);
    ergokeeb_write_u16_le(&set_pkt[9], 1600);
    ergokeeb_write_u16_le(&set_pkt[11], 350);
    ergokeeb_write_u16_le(&set_pkt[13], 150);
    set_pkt[15] = 18;
    set_pkt[16] = 30;
    set_pkt[17] = ERGOKEEB_SFLAG_AXIS_LOCK | ERGOKEEB_SFLAG_INVERT_H;
    set_pkt[18] = 16;
    set_pkt[19] = 20;
    set_pkt[20] = ERGOKEEB_SFLAG_INVERT_V | ERGOKEEB_SFLAG_HORIZ_ENABLE;
    set_pkt[21] = ERGOKEEB_AMFLAG_ENABLED | ERGOKEEB_AMFLAG_SCROLL_TRIG;
    set_pkt[22] = 3;
    ergokeeb_write_u16_le(&set_pkt[23], 900);
    set_pkt[25] = 15;
    set_pkt[26] = 1; // save to EEPROM

    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert(set_pkt[2] == EK_HID_OK);
    assert(g_mock_apply_count == 1);
    assert(g_mock_save_count == 1);
    assert(ergokeeb_eeprom_is_valid(&g_mock_eeprom));

    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_CORE_CONFIG};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert(get_pkt[2] == EK_HID_OK);
    assert(get_pkt[3] == ERGOKEEB_TB_MODE_BOTH);
    assert(get_pkt[5] == ERGOKEEB_TB_MODE_DISABLED);
    assert(ergokeeb_read_u16_le(&get_pkt[7]) == 1200);
    assert(ergokeeb_read_u16_le(&get_pkt[9]) == 1600);
    assert(get_pkt[15] == 18 && get_pkt[16] == 30);
    assert(get_pkt[22] == 3 && ergokeeb_read_u16_le(&get_pkt[23]) == 900 && get_pkt[25] == 15);
    assert(sc_am == true);
}

static void test_webhid_set_and_get_layer_modes_both_sides(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };

    uint8_t pkt[32];
    memset(pkt, ERGOKEEB_TB_MODE_INHERIT, sizeof(pkt));
    pkt[0] = ERGOKEEB_HID_CMD_ID;
    pkt[1] = EK_HID_SET_LAYER_MODES;
    pkt[2] = 1; // right side
    pkt[3] = 1; // save eeprom
    pkt[4 + 1] = ERGOKEEB_TB_MODE_SCROLL;
    pkt[4 + 3] = ERGOKEEB_TB_MODE_BOTH;
    pkt[4 + 5] = 99; // invalid -> should sanitize to INHERIT

    assert(ergokeeb_webhid_handle_packet(pkt, 32, &ctx) == true);
    assert(pkt[2] == EK_HID_OK);

    uint8_t g_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_LAYER_MODES, 1};
    assert(ergokeeb_webhid_handle_packet(g_pkt, 32, &ctx) == true);
    assert(g_pkt[2] == EK_HID_OK && g_pkt[3] == 1);
    assert(g_pkt[4 + 1] == ERGOKEEB_TB_MODE_SCROLL);
    assert(g_pkt[4 + 3] == ERGOKEEB_TB_MODE_BOTH);
    assert(g_pkt[4 + 5] == ERGOKEEB_TB_MODE_INHERIT);
}

static void test_webhid_reset_and_coexistence_with_vial(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    bool     am_en = false, sc_am = true;
    uint8_t  am_layer = 2, am_thresh = 50;
    uint16_t am_time = 2000;
    st.right_cpi = 3200;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };

    // Vial packet (0xFE) must NOT be intercepted
    uint8_t vial_pkt[32] = {0xFE, 0x00};
    assert(ergokeeb_webhid_handle_packet(vial_pkt, 32, &ctx) == false);

    // Reset defaults restores factory values
    uint8_t rst_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_RESET_DEFAULTS};
    assert(ergokeeb_webhid_handle_packet(rst_pkt, 32, &ctx) == true);
    assert(rst_pkt[2] == EK_HID_OK);
    assert(st.right_cpi == 1000 && am_en == true && am_layer == 4 && am_time == 650);
}

static void test_auto_mouse_layer_does_not_shadow_layer1_scroll(void) {
    // Exact user scenario: Right default = BOTH, L0 = CURSOR, L1 = SCROLL, L4 = CURSOR
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    st.right.base_mode           = ERGOKEEB_TB_MODE_BOTH;
    st.right.last_effective_mode = ERGOKEEB_TB_MODE_BOTH;
    rcfg.layer_overrides_enable  = true;
    rcfg.layer_modes[0]          = ERGOKEEB_TB_MODE_CURSOR;
    rcfg.layer_modes[1]          = ERGOKEEB_TB_MODE_SCROLL;
    rcfg.layer_modes[4]          = ERGOKEEB_TB_MODE_CURSOR;

    // Auto-Mouse L4 active simultaneously with L1 _NAV -> must resolve to L1 (SCROLL ONLY)
    uint32_t mask_l1_and_l4 = (1UL << 1) | (1UL << 4);
    uint8_t  eff_layer      = ergokeeb_resolve_active_layer(mask_l1_and_l4, 1UL, 4, true);
    assert(eff_layer == 1);

    ergokeeb_trackball_deltas_t d = { .x = 0, .y = 24, .h = 0, .v = 0, .buttons = 0 };
    ergokeeb_process_trackball_side(&st.right, &rcfg, &d, eff_layer);
    assert(d.x == 0 && d.y == 0);
    assert(d.v == -1);

    // Only Auto-Mouse L4 active (no lower user layer) -> resolves to L4 (CURSOR)
    assert(ergokeeb_resolve_active_layer(1UL << 4, 1UL, 4, true) == 4);

    // L4 manually held (am_auto_active = false) -> resolves to L4 (CURSOR)
    assert(ergokeeb_resolve_active_layer(mask_l1_and_l4, 1UL, 4, false) == 4);

    // No non-base layer active -> resolves to L0 (CURSOR)
    assert(ergokeeb_resolve_active_layer(0UL, 1UL, 4, false) == 0);
}

static void test_am_two_key_toggle_state_machine(void) {
    ergokeeb_am_combo_state_t st = {0};
    uint8_t k1 = ERGOKEEB_PACK_KEYPOS(4, 6);
    uint8_t k2 = ERGOKEEB_PACK_KEYPOS(4, 4);

    assert(ERGOKEEB_KEYPOS_ROW(k1) == 4 && ERGOKEEB_KEYPOS_COL(k1) == 6);
    assert(ERGOKEEB_KEYPOS_ROW(k2) == 4 && ERGOKEEB_KEYPOS_COL(k2) == 4);

    // Disabled -> always passthrough
    assert(ergokeeb_am_combo_process(&st, false, k1, k2, 4, 6, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);
    assert(ergokeeb_am_combo_process(&st, false, k1, k2, 4, 4, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);

    // Identical keys guard -> always passthrough
    assert(ergokeeb_am_combo_process(&st, true, k1, k1, 4, 6, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);

    // Order 1: press (4,6) then (4,4) -> triggers toggle, suppresses (4,4) release, re-arms on release
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 6, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 4, true) == ERGOKEEB_AM_COMBO_TOGGLED);
    // Repeated press while held -> does NOT double toggle
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 4, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);
    // Releasing (4,4) is swallowed
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 4, false) == ERGOKEEB_AM_COMBO_SWALLOW);
    // Releasing (4,6) passes through normally
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 6, false) == ERGOKEEB_AM_COMBO_PASSTHROUGH);

    // Order 2: press (4,4) then (4,6) -> re-armed, triggers again, suppresses (4,6) release
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 4, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 6, true) == ERGOKEEB_AM_COMBO_TOGGLED);
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 6, false) == ERGOKEEB_AM_COMBO_SWALLOW);
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 4, 4, false) == ERGOKEEB_AM_COMBO_PASSTHROUGH);

    // Unrelated key -> always passthrough
    assert(ergokeeb_am_combo_process(&st, true, k1, k2, 1, 2, true) == ERGOKEEB_AM_COMBO_PASSTHROUGH);
}

static void test_webhid_am_two_key_toggle_roundtrip(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    bool     am_en = true, sc_am = false, am_tc_en = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint8_t  am_k1 = ERGOKEEB_PACK_KEYPOS(4, 6), am_k2 = ERGOKEEB_PACK_KEYPOS(4, 4);
    uint16_t am_time = 650;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .am_toggle_combo_enabled = &am_tc_en, .am_toggle_key1 = &am_k1, .am_toggle_key2 = &am_k2,
        .layer_count = 6, .capabilities = ERGOKEEB_CAP_AM_TOGGLE_COMBO, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };

    uint8_t set_pkt[32] = {0};
    set_pkt[0] = ERGOKEEB_HID_CMD_ID;
    set_pkt[1] = EK_HID_SET_CORE_CONFIG;
    set_pkt[7] = 800 & 0xFF; set_pkt[8] = 800 >> 8;
    set_pkt[9] = 1000 & 0xFF; set_pkt[10] = 1000 >> 8;
    set_pkt[11] = 400 & 0xFF; set_pkt[12] = 400 >> 8;
    set_pkt[13] = 200 & 0xFF; set_pkt[14] = 200 >> 8;
    set_pkt[15] = 24; set_pkt[16] = 24; set_pkt[18] = 24; set_pkt[19] = 24;
    set_pkt[21] = ERGOKEEB_AMFLAG_ENABLED | ERGOKEEB_AMFLAG_TOGGLE_COMBO;
    set_pkt[22] = 4;
    ergokeeb_write_u16_le(&set_pkt[23], 650);
    set_pkt[25] = 10;
    set_pkt[26] = 1; // save EEPROM
    set_pkt[27] = ERGOKEEB_PACK_KEYPOS(4, 6);
    set_pkt[28] = ERGOKEEB_PACK_KEYPOS(4, 4);

    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert(set_pkt[2] == EK_HID_OK);
    assert(am_tc_en == true);
    assert(am_k1 == ERGOKEEB_PACK_KEYPOS(4, 6));
    assert(am_k2 == ERGOKEEB_PACK_KEYPOS(4, 4));
    assert(sizeof(ergokeeb_eeprom_config_t) <= 64);

    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_CORE_CONFIG};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert((get_pkt[21] & ERGOKEEB_AMFLAG_TOGGLE_COMBO) != 0);
    assert(get_pkt[27] == ERGOKEEB_PACK_KEYPOS(4, 6));
    assert(get_pkt[28] == ERGOKEEB_PACK_KEYPOS(4, 4));

    // Legacy client packet with trailing zero bytes must NOT clobber saved key1/key2
    uint8_t legacy_pkt[32] = {0};
    legacy_pkt[0] = ERGOKEEB_HID_CMD_ID;
    legacy_pkt[1] = EK_HID_SET_CORE_CONFIG;
    legacy_pkt[21] = ERGOKEEB_AMFLAG_ENABLED;
    legacy_pkt[22] = 4;
    ergokeeb_write_u16_le(&legacy_pkt[23], 650);
    legacy_pkt[25] = 10;
    assert(ergokeeb_webhid_handle_packet(legacy_pkt, 32, &ctx) == true);
    assert(am_tc_en == false);
    assert(am_k1 == ERGOKEEB_PACK_KEYPOS(4, 6));
    assert(am_k2 == ERGOKEEB_PACK_KEYPOS(4, 4));
}

static void test_webhid_trackpad_flags_roundtrip(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    uint8_t  tp_flags = (uint8_t)(ERGOKEEB_TPFLAG_VALID | ERGOKEEB_TPFLAG_TAP_ENABLE | ERGOKEEB_TPFLAG_CIRCULAR_SCROLL);

    assert(sizeof(ergokeeb_eeprom_config_t) <= 64);

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .trackpad_flags = &tp_flags,
        .layer_count = 6, .capabilities = ERGOKEEB_CAP_TRACKPAD, .model_name = "Corne TP Dual",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };

    // GET_INFO advertises ERGOKEEB_CAP_TRACKPAD
    uint8_t info_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(info_pkt, 32, &ctx) == true);
    assert((info_pkt[4] & ERGOKEEB_CAP_TRACKPAD) != 0);

    // SET_CORE_CONFIG updates trackpad_flags (Tap OFF, Circular Scroll ON, Cursor Glide ON)
    uint8_t set_pkt[32] = {0};
    set_pkt[0] = ERGOKEEB_HID_CMD_ID;
    set_pkt[1] = EK_HID_SET_CORE_CONFIG;
    set_pkt[15] = 24; set_pkt[16] = 24; set_pkt[18] = 24; set_pkt[19] = 24;
    set_pkt[21] = ERGOKEEB_AMFLAG_ENABLED;
    set_pkt[22] = 4;
    ergokeeb_write_u16_le(&set_pkt[23], 650);
    set_pkt[25] = 10;
    set_pkt[26] = 1;
    set_pkt[29] = (uint8_t)(ERGOKEEB_TPFLAG_VALID | ERGOKEEB_TPFLAG_CIRCULAR_SCROLL | ERGOKEEB_TPFLAG_CURSOR_GLIDE);
    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert((tp_flags & ERGOKEEB_TPFLAG_TAP_ENABLE) == 0);
    assert((tp_flags & ERGOKEEB_TPFLAG_CIRCULAR_SCROLL) != 0);
    assert((tp_flags & ERGOKEEB_TPFLAG_CURSOR_GLIDE) != 0);

    // GET_CORE_CONFIG returns byte 29 intact
    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_CORE_CONFIG};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert(get_pkt[29] == (uint8_t)(ERGOKEEB_TPFLAG_VALID | ERGOKEEB_TPFLAG_CIRCULAR_SCROLL | ERGOKEEB_TPFLAG_CURSOR_GLIDE));

    // Legacy zero-byte packet (VALID=0) must NOT clobber trackpad_flags
    uint8_t legacy_pkt[32] = {0};
    legacy_pkt[0] = ERGOKEEB_HID_CMD_ID;
    legacy_pkt[1] = EK_HID_SET_CORE_CONFIG;
    legacy_pkt[21] = ERGOKEEB_AMFLAG_ENABLED;
    legacy_pkt[22] = 4;
    ergokeeb_write_u16_le(&legacy_pkt[23], 650);
    legacy_pkt[25] = 10;
    assert(ergokeeb_webhid_handle_packet(legacy_pkt, 32, &ctx) == true);
    assert((tp_flags & ERGOKEEB_TPFLAG_CURSOR_GLIDE) != 0);
    assert((tp_flags & ERGOKEEB_TPFLAG_CIRCULAR_SCROLL) != 0);
}

static ergokeeb_layer_rgb_eeprom_t g_mock_lrgb_eeprom;
static int                         g_mock_lrgb_apply_count = 0;
static int                         g_mock_lrgb_save_count  = 0;

static void mock_apply_lrgb(void) { g_mock_lrgb_apply_count++; }
static void mock_save_lrgb(const ergokeeb_layer_rgb_eeprom_t *lrgb) {
    g_mock_lrgb_eeprom = *lrgb;
    g_mock_lrgb_save_count++;
}
static void mock_load_lrgb_defaults(ergokeeb_layer_rgb_eeprom_t *lrgb) {
    memset(lrgb, 0, sizeof(*lrgb));
    lrgb->magic       = ERGOKEEB_LAYER_RGB_MAGIC;
    lrgb->flags       = (uint8_t)(ERGOKEEB_LRGB_VALID | ERGOKEEB_LRGB_USE_GLOBAL_VAL);
    lrgb->active_mask = 0x3E;
    lrgb->hsv[1][0]   = 128; lrgb->hsv[1][1] = 255; lrgb->hsv[1][2] = 180;
    lrgb->hsv[2][0]   = 28;  lrgb->hsv[2][1] = 255; lrgb->hsv[2][2] = 180;
}

static void test_webhid_layer_rgb_roundtrip_and_reset(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    ergokeeb_layer_rgb_eeprom_t     lrgb;
    mock_load_lrgb_defaults(&lrgb);

    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    g_mock_lrgb_apply_count = 0;
    g_mock_lrgb_save_count  = 0;

    assert(sizeof(ergokeeb_layer_rgb_eeprom_t) == 28);
    assert(ERGOKEEB_LAYER_RGB_EEPROM_OFFSET + sizeof(ergokeeb_layer_rgb_eeprom_t) <= 128);

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
        .layer_rgb = &lrgb, .capabilities_ext = ERGOKEEB_CAP2_LAYER_RGB,
        .apply_layer_rgb = mock_apply_lrgb,
        .save_layer_rgb_eeprom = mock_save_lrgb,
        .load_layer_rgb_defaults = mock_load_lrgb_defaults,
    };

    // GET_INFO advertises ERGOKEEB_CAP2_LAYER_RGB in data[31]
    uint8_t info_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(info_pkt, 32, &ctx) == true);
    assert(info_pkt[2] == EK_HID_OK);
    assert((info_pkt[31] & ERGOKEEB_CAP2_LAYER_RGB) != 0);

    // SET_LAYER_RGB live + save
    uint8_t set_pkt[32] = {0};
    set_pkt[0] = ERGOKEEB_HID_CMD_ID;
    set_pkt[1] = EK_HID_SET_LAYER_RGB;
    set_pkt[2] = 1; // save to EEPROM
    set_pkt[3] = (uint8_t)(ERGOKEEB_LRGB_ENABLED | ERGOKEEB_LRGB_TINT_ONLY);
    set_pkt[4] = 0x2A; // layers 1, 3, 5
    set_pkt[5 + 1 * 3 + 0] = 42;
    set_pkt[5 + 1 * 3 + 1] = 200;
    set_pkt[5 + 1 * 3 + 2] = 150;
    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert(set_pkt[2] == EK_HID_OK);
    assert(g_mock_lrgb_apply_count == 1);
    assert(g_mock_lrgb_save_count == 1);
    assert(ergokeeb_layer_rgb_is_valid(&g_mock_lrgb_eeprom));
    assert(g_mock_lrgb_eeprom.active_mask == 0x2A);

    // GET_LAYER_RGB roundtrip
    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_LAYER_RGB};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert(get_pkt[2] == EK_HID_OK);
    assert((get_pkt[3] & (ERGOKEEB_LRGB_ENABLED | ERGOKEEB_LRGB_TINT_ONLY | ERGOKEEB_LRGB_VALID)) == (ERGOKEEB_LRGB_ENABLED | ERGOKEEB_LRGB_TINT_ONLY | ERGOKEEB_LRGB_VALID));
    assert(get_pkt[4] == 0x2A);
    assert(get_pkt[5 + 1 * 3 + 0] == 42 && get_pkt[5 + 1 * 3 + 1] == 200 && get_pkt[5 + 1 * 3 + 2] == 150);

    // RESET_DEFAULTS restores layer RGB defaults too
    uint8_t rst_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_RESET_DEFAULTS};
    assert(ergokeeb_webhid_handle_packet(rst_pkt, 32, &ctx) == true);
    assert((lrgb.flags & ERGOKEEB_LRGB_ENABLED) == 0);
    assert(lrgb.active_mask == 0x3E);
    assert(lrgb.hsv[1][0] == 128 && lrgb.hsv[2][0] == 28);
    assert(g_mock_lrgb_apply_count == 2);
    assert(g_mock_lrgb_save_count == 2);
}

static ergokeeb_layer_cpi_eeprom_t g_mock_lcpi_eeprom;
static int                         g_mock_lcpi_save_count = 0;

static void mock_save_lcpi(const ergokeeb_layer_cpi_eeprom_t *lcpi) {
    g_mock_lcpi_eeprom = *lcpi;
    g_mock_lcpi_save_count++;
}
static void mock_load_lcpi_defaults(ergokeeb_layer_cpi_eeprom_t *lcpi) {
    memset(lcpi, 0, sizeof(*lcpi));
    lcpi->magic = ERGOKEEB_LAYER_CPI_MAGIC;
    lcpi->flags = ERGOKEEB_LCPI_VALID;
}

static void test_arrow_keys_mode_and_clamping(void) {
    ergokeeb_side_scroll_config_t cfg = default_cfg();
    cfg.divisor_h = 20.0f;
    cfg.divisor_v = 20.0f;
    cfg.axis_lock = false;
    cfg.layer_overrides_enable = true;
    cfg.layer_modes[1] = ERGOKEEB_TB_MODE_ARROWS;
    ergokeeb_dual_trackball_state_t st = default_state();

    // Fractional accumulation on L1: +10 doesn't trigger yet, another +15 triggers +1 Right (remainder 0.25)
    ergokeeb_trackball_deltas_t d1 = {.x = 10, .y = 0, .buttons = 0x02};
    ergokeeb_process_trackball_side(&st.right, &cfg, &d1, 1);
    assert(d1.x == 0 && d1.y == 0 && d1.h == 0 && d1.v == 0);
    assert(d1.arrow_x == 0 && d1.arrow_y == 0 && d1.buttons == 0x02);

    ergokeeb_trackball_deltas_t d2 = {.x = 15, .y = -45};
    ergokeeb_process_trackball_side(&st.right, &cfg, &d2, 1);
    assert(d2.x == 0 && d2.y == 0 && d2.h == 0 && d2.v == 0);
    assert(d2.arrow_x == 1 && d2.arrow_y == -2);

    // Axis lock drops smaller axis
    cfg.axis_lock = true;
    ergokeeb_side_reset_accum(&st.right);
    ergokeeb_trackball_deltas_t d3 = {.x = -40, .y = 30};
    ergokeeb_process_trackball_side(&st.right, &cfg, &d3, 1);
    assert(d3.arrow_x == -2 && d3.arrow_y == 0);

    // Extreme bursts clamp to [-4, 4]
    ergokeeb_side_reset_accum(&st.right);
    ergokeeb_trackball_deltas_t d4 = {.x = 400, .y = -400};
    cfg.axis_lock = false;
    ergokeeb_process_trackball_side(&st.right, &cfg, &d4, 1);
    assert(d4.arrow_x == 4 && d4.arrow_y == -4);

    // Switching back to L0 cursor clears arrow accum and outputs zero arrows
    ergokeeb_trackball_deltas_t d5 = {.x = 12, .y = -8};
    ergokeeb_process_trackball_side(&st.right, &cfg, &d5, 0);
    assert(d5.x == 12 && d5.y == -8 && d5.arrow_x == 0 && d5.arrow_y == 0);
}

static void test_webhid_layer_cpi_roundtrip_and_reset(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    ergokeeb_layer_cpi_eeprom_t     lcpi;
    mock_load_lcpi_defaults(&lcpi);

    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    g_mock_apply_count = 0;
    g_mock_lcpi_save_count = 0;

    assert(sizeof(ergokeeb_layer_cpi_eeprom_t) == 19);
    assert(ERGOKEEB_LAYER_CPI_EEPROM_OFFSET + sizeof(ergokeeb_layer_cpi_eeprom_t) <= 128);

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
        .capabilities_ext = (uint8_t)(ERGOKEEB_CAP2_LAYER_RGB | ERGOKEEB_CAP2_LAYER_CPI | ERGOKEEB_CAP2_ARROW_MODE),
        .layer_cpi = &lcpi,
        .save_layer_cpi_eeprom = mock_save_lcpi,
        .load_layer_cpi_defaults = mock_load_lcpi_defaults,
    };

    // GET_INFO advertises LAYER_CPI and ARROW_MODE
    uint8_t info_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(info_pkt, 32, &ctx) == true);
    assert((info_pkt[31] & ERGOKEEB_CAP2_LAYER_CPI) != 0);
    assert((info_pkt[31] & ERGOKEEB_CAP2_ARROW_MODE) != 0);

    // SET_LAYER_CPI: Left L2=600 (12*50), Right L4=450 (9*50)
    uint8_t set_pkt[32] = {0};
    set_pkt[0] = ERGOKEEB_HID_CMD_ID;
    set_pkt[1] = EK_HID_SET_LAYER_CPI;
    set_pkt[2] = 1; // save
    set_pkt[3] = (uint8_t)(ERGOKEEB_LCPI_LEFT_ENABLE | ERGOKEEB_LCPI_RIGHT_ENABLE);
    set_pkt[4 + 2]  = 12;
    set_pkt[12 + 4] = 9;
    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert(set_pkt[2] == EK_HID_OK);
    assert(g_mock_apply_count == 1 && g_mock_lcpi_save_count == 1);
    assert(ergokeeb_resolve_layer_cpi(&lcpi, true, 2, 800) == 600);
    assert(ergokeeb_resolve_layer_cpi(&lcpi, true, 0, 800) == 800);
    assert(ergokeeb_resolve_layer_cpi(&lcpi, false, 4, 1000) == 450);

    // GET_LAYER_CPI roundtrip
    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_LAYER_CPI};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert(get_pkt[2] == EK_HID_OK);
    assert(get_pkt[4 + 2] == 12 && get_pkt[12 + 4] == 9);

    // RESET_DEFAULTS clears overrides
    uint8_t rst_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_RESET_DEFAULTS};
    assert(ergokeeb_webhid_handle_packet(rst_pkt, 32, &ctx) == true);
    assert(ergokeeb_resolve_layer_cpi(&lcpi, false, 4, 1000) == 1000);
    assert(g_mock_lcpi_save_count == 2);
}

static ergokeeb_cad_config_eeprom_t g_mock_cad_eeprom;
static int                          g_mock_cad_save_count = 0;

static void mock_save_cad(const ergokeeb_cad_config_eeprom_t *cad) {
    g_mock_cad_eeprom = *cad;
    g_mock_cad_save_count++;
}
static void mock_load_cad_defaults(ergokeeb_cad_config_eeprom_t *cad) {
    memset(cad, 0, sizeof(*cad));
    cad->magic      = ERGOKEEB_CAD_MAGIC;
    cad->profile    = 0;
    cad->flags      = ERGOKEEB_CADFLAG_VALID;
    cad->release_ms = 140;
}

static void test_cad_profiles_chords(void) {
    ergokeeb_cad_chord_t c;
    // 0: Fusion 360 / AutoCAD
    c = ergokeeb_get_cad_chord(0, false); assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == ERGOKEEB_CAD_MOD_SHIFT);
    c = ergokeeb_get_cad_chord(0, true);  assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == 0);
    // 1: Blender
    c = ergokeeb_get_cad_chord(1, false); assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == 0);
    c = ergokeeb_get_cad_chord(1, true);  assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == ERGOKEEB_CAD_MOD_SHIFT);
    // 2: SolidWorks
    c = ergokeeb_get_cad_chord(2, false); assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == 0);
    c = ergokeeb_get_cad_chord(2, true);  assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == ERGOKEEB_CAD_MOD_CTRL);
    // 3: Onshape
    c = ergokeeb_get_cad_chord(3, false); assert(c.buttons == ERGOKEEB_MBTN_RIGHT && c.mods == 0);
    c = ergokeeb_get_cad_chord(3, true);  assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == 0);
    // 4: FreeCAD
    c = ergokeeb_get_cad_chord(4, false); assert(c.buttons == (ERGOKEEB_MBTN_MIDDLE | ERGOKEEB_MBTN_LEFT) && c.mods == 0);
    c = ergokeeb_get_cad_chord(4, true);  assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == 0);
    // 5: Rhino / KiCad 3D
    c = ergokeeb_get_cad_chord(5, false); assert(c.buttons == ERGOKEEB_MBTN_RIGHT && c.mods == 0);
    c = ergokeeb_get_cad_chord(5, true);  assert(c.buttons == ERGOKEEB_MBTN_RIGHT && c.mods == ERGOKEEB_CAD_MOD_SHIFT);
    // 6: Maya / Alias
    c = ergokeeb_get_cad_chord(6, false); assert(c.buttons == ERGOKEEB_MBTN_LEFT && c.mods == ERGOKEEB_CAD_MOD_ALT);
    c = ergokeeb_get_cad_chord(6, true);  assert(c.buttons == ERGOKEEB_MBTN_MIDDLE && c.mods == ERGOKEEB_CAD_MOD_ALT);
}

static void test_cad_auto_hold_drag_lifecycle(void) {
    ergokeeb_cad_drag_state_t st = {0};
    ergokeeb_cad_drag_step_out_t o;

    // 1. Sub-threshold horizontal nudge (2 < 4) stays IDLE and zeros XY
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 2, 0, false, 1000);
    assert(st.active == false && st.gesture == ERGOKEEB_CAD_GESTURE_IDLE && o.zero_xy == true && o.press_mods == 0 && o.hold_buttons == 0);

    // 2. Crossing threshold on X locks ORBIT (Fusion = SHIFT + MMB) -> MOD_SETTLE (mods down, btn=0, xy=0)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 3, 0, false, 1002);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_ORBIT && st.phase == ERGOKEEB_CAD_PHASE_MOD_SETTLE);
    assert(o.press_mods == ERGOKEEB_CAD_MOD_SHIFT && o.hold_buttons == 0 && o.zero_xy == true);

    // 3. Before 12ms settle elapses, keep buttons=0 and xy=0
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 4, 0, false, 1010);
    assert(st.phase == ERGOKEEB_CAD_PHASE_MOD_SETTLE && o.hold_buttons == 0 && o.zero_xy == true);

    // 4. At +12ms, advance to BTN_PRIME (MMB down, xy=0)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 4, 0, false, 1014);
    assert(st.phase == ERGOKEEB_CAD_PHASE_BTN_PRIME && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == true);

    // 5. At +10ms in BTN_PRIME, advance to DRAG (final zero_xy prime tick), then next tick streams XY
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 1024);
    assert(st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == true && o.zoom_v == 0);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 5, -1, false, 1025);
    assert(st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == false && o.zoom_v == 0);

    // 6. Idle for 100ms (< 140ms): keep holding MMB
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 1124);
    assert(st.active == true && st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.release_mods == 0);

    // 7. Switch Orbit -> Pan while active: release SHIFT, start Pan (MMB only -> BTN_PRIME)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, true, false, 3, 2, false, 1130);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_PAN && st.phase == ERGOKEEB_CAD_PHASE_BTN_PRIME);
    assert(o.release_mods == ERGOKEEB_CAD_MOD_SHIFT && o.press_mods == 0 && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == true);

    // 8. Complete BTN_PRIME (+10ms) -> DRAG, then idle >= 140ms with no mods releases Pan immediately to IDLE
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, true, false, 0, 0, false, 1140);
    assert(st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, true, false, 0, 0, false, 1275);
    assert(st.active == false && st.gesture == ERGOKEEB_CAD_GESTURE_IDLE && o.hold_buttons == 0 && o.release_mods == 0);

    // 9. Vertical motion in Orbit+Zoom mode locks ZOOM (no buttons, no mods, wheel ticks)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, -24, false, 2000);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_ZOOM && o.hold_buttons == 0 && o.press_mods == 0 && o.zero_xy == true && o.zoom_v == 1);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 48, false, 2010);
    assert(st.gesture == ERGOKEEB_CAD_GESTURE_ZOOM && o.zoom_v == -2 && o.zero_xy == true);
    // Zoom stops -> resets to IDLE after release_ms
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 2155);
    assert(st.active == false && st.gesture == ERGOKEEB_CAD_GESTURE_IDLE);

    // 10. Next Left/Right motion enters ORBIT again; idle triggers REL_WAIT (btn up -> 10ms -> mod up)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, -6, 0, false, 3000);
    assert(st.gesture == ERGOKEEB_CAD_GESTURE_ORBIT && st.phase == ERGOKEEB_CAD_PHASE_MOD_SETTLE && o.press_mods == ERGOKEEB_CAD_MOD_SHIFT);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 3012);
    assert(st.phase == ERGOKEEB_CAD_PHASE_BTN_PRIME);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, -3, 0, false, 3022);
    assert(st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 3162);
    assert(st.active == true && st.phase == ERGOKEEB_CAD_PHASE_REL_WAIT && o.hold_buttons == 0 && o.release_mods == 0);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 3172);
    assert(st.active == false && st.gesture == ERGOKEEB_CAD_GESTURE_IDLE && o.release_mods == ERGOKEEB_CAD_MOD_SHIFT);

    // 11. Interrupt by other cursor releases immediately
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 6, 0, false, 4000);
    assert(st.active == true);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, true, 4005);
    assert(st.active == false && o.release_mods == ERGOKEEB_CAD_MOD_SHIFT && o.hold_buttons == 0);
}

static void test_cad_single_side_button_clear_no_stuck(void) {
    // Mirrors QMK pointing_device.c persisting local_mouse_report.buttons across ticks
    ergokeeb_cad_drag_state_t st = {0};
    uint8_t buttons  = ERGOKEEB_MBTN_LEFT; // User physically holding LMB
    uint8_t injected = 0;

    // Trigger Fusion Orbit -> MOD_SETTLE -> BTN_PRIME (injects MMB)
    ergokeeb_cad_drag_step_out_t o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 5, 0, false, 100);
    buttons &= (uint8_t)~injected; injected = o.hold_buttons; buttons |= injected;
    assert(buttons == ERGOKEEB_MBTN_LEFT); // MMB not down yet during MOD_SETTLE

    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 112);
    buttons &= (uint8_t)~injected; injected = o.hold_buttons; buttons |= injected;
    assert(buttons == (ERGOKEEB_MBTN_LEFT | ERGOKEEB_MBTN_MIDDLE));

    // User releases physical LMB; CAD still holds MMB
    buttons &= (uint8_t)~ERGOKEEB_MBTN_LEFT;
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 4, 0, false, 122);
    buttons &= (uint8_t)~injected; injected = o.hold_buttons; buttons |= injected;
    assert(buttons == ERGOKEEB_MBTN_MIDDLE);

    // Idle >= 140ms -> REL_WAIT releases injected MMB cleanly (no stuck button!)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, 0, false, 262);
    buttons &= (uint8_t)~injected; injected = o.hold_buttons; buttons |= injected;
    assert(buttons == 0 && injected == 0);
}

static void test_cad_both_sides_orbit_zoom_arbitration(void) {
    uint8_t active_side = 0;
    ergokeeb_cad_drag_state_t st = {0};
    ergokeeb_cad_drag_step_out_t o;

    // 1. Both sides CAD Orbit+Zoom; Left idle (0,0), Right moves (6,0) -> RUN_RIGHT, locks ORBIT (not cursor)
    ergokeeb_cad_dual_action_t act = ergokeeb_cad_dual_arbitrate(&active_side, st.active, 0, 0, 6, 0);
    assert(act == ERGOKEEB_CAD_DUAL_RUN_RIGHT && active_side == 1);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 6, 0, false, 100);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_ORBIT && o.press_mods == ERGOKEEB_CAD_MOD_SHIFT);

    // 2. Right stops (stays active in drag tail); Left moves (0,-24) -> HANDOFF_L interrupts Right cleanly
    act = ergokeeb_cad_dual_arbitrate(&active_side, st.active, 0, -24, 0, 0);
    assert(act == ERGOKEEB_CAD_DUAL_HANDOFF_L && active_side == 0);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, false, false, true, 0, 0, true, 120);
    assert(st.active == false && o.release_mods == ERGOKEEB_CAD_MOD_SHIFT && o.hold_buttons == 0);

    // 3. Next tick Left runs RUN_LEFT and locks ZOOM (zoom_v == 1)
    act = ergokeeb_cad_dual_arbitrate(&active_side, st.active, 0, -24, 0, 0);
    assert(act == ERGOKEEB_CAD_DUAL_RUN_LEFT && active_side == 0);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, -24, false, 125);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_ZOOM && o.zoom_v == 1 && o.zero_xy == true);

    // 4. Simultaneous motion when idle picks side with larger magnitude (r_mag > l_mag -> Right)
    ergokeeb_cad_state_clear(&st);
    act = ergokeeb_cad_dual_arbitrate(&active_side, st.active, 2, 1, 5, 4);
    assert(act == ERGOKEEB_CAD_DUAL_RUN_RIGHT && active_side == 1);
}

static void test_cad_orbit_only_mode(void) {
    ergokeeb_cad_drag_state_t st = {0};
    ergokeeb_cad_drag_step_out_t o;

    // 1. Pure vertical motion (0, -24) with allow_zoom=false engages ORBIT immediately (no zoom!)
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 0, -24, false, 5000);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_ORBIT && st.phase == ERGOKEEB_CAD_PHASE_MOD_SETTLE);
    assert(o.press_mods == ERGOKEEB_CAD_MOD_SHIFT && o.hold_buttons == 0 && o.zoom_v == 0 && o.zero_xy == true);

    // 2. Step MOD_SETTLE (12ms) -> BTN_PRIME (10ms) -> DRAG streaming full 2D XY
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 0, 0, false, 5012);
    assert(st.phase == ERGOKEEB_CAD_PHASE_BTN_PRIME && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == true);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 0, 0, false, 5022);
    assert(st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == true);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 3, -9, false, 5025);
    assert(st.phase == ERGOKEEB_CAD_PHASE_DRAG && o.hold_buttons == ERGOKEEB_MBTN_MIDDLE && o.zero_xy == false && o.zoom_v == 0);

    // 3. Idle >= 140ms releases via REL_WAIT -> IDLE
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 0, 0, false, 5165);
    assert(st.active == true && st.phase == ERGOKEEB_CAD_PHASE_REL_WAIT && o.hold_buttons == 0 && o.release_mods == 0);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 0, 0, false, 5175);
    assert(st.active == false && st.gesture == ERGOKEEB_CAD_GESTURE_IDLE && o.release_mods == ERGOKEEB_CAD_MOD_SHIFT);

    // 4. Switching from active ZOOM to allow_zoom=false resets cleanly
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, true, 0, -24, false, 6000);
    assert(st.active == true && st.gesture == ERGOKEEB_CAD_GESTURE_ZOOM && o.zoom_v == 1);
    o = ergokeeb_cad_drag_step(&st, 0, 140, 24.0f, true, true, false, false, 0, -5, false, 6005);
    assert(st.active == false && st.gesture == ERGOKEEB_CAD_GESTURE_IDLE && o.zoom_v == 0);

    // 5. WebHID sanitize & roundtrip accepts ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY (7)
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t tb   = default_state();
    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &tb,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
    };
    uint8_t set_core[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_SET_CORE_CONFIG};
    set_core[3] = ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY;
    set_core[5] = ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY;
    set_core[15] = 24; set_core[16] = 24; set_core[18] = 24; set_core[19] = 24;
    set_core[21] = ERGOKEEB_AMFLAG_ENABLED; set_core[22] = 4; ergokeeb_write_u16_le(&set_core[23], 650); set_core[25] = 10;
    assert(ergokeeb_webhid_handle_packet(set_core, 32, &ctx) == true);
    assert(tb.left.base_mode == ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY && tb.right.base_mode == ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY);

    uint8_t set_lm[32];
    memset(set_lm, ERGOKEEB_TB_MODE_INHERIT, sizeof(set_lm));
    set_lm[0] = ERGOKEEB_HID_CMD_ID; set_lm[1] = EK_HID_SET_LAYER_MODES; set_lm[2] = 1; set_lm[3] = 0;
    set_lm[4 + 2] = ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY;
    assert(ergokeeb_webhid_handle_packet(set_lm, 32, &ctx) == true);
    assert(rcfg.layer_modes[2] == ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY);
}

static void test_webhid_cad_config_roundtrip_and_reset(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    ergokeeb_cad_config_eeprom_t    cad;
    mock_load_cad_defaults(&cad);

    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    g_mock_cad_save_count = 0;

    assert(sizeof(ergokeeb_cad_config_eeprom_t) == 6);
    assert(ERGOKEEB_CAD_EEPROM_OFFSET + sizeof(ergokeeb_cad_config_eeprom_t) <= 128);

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
        .capabilities_ext = (uint8_t)(ERGOKEEB_CAP2_LAYER_RGB | ERGOKEEB_CAP2_LAYER_CPI | ERGOKEEB_CAP2_ARROW_MODE | ERGOKEEB_CAP2_CAD_MODE),
        .cad_cfg = &cad,
        .save_cad_eeprom = mock_save_cad,
        .load_cad_defaults = mock_load_cad_defaults,
    };

    uint8_t info_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(info_pkt, 32, &ctx) == true);
    assert((info_pkt[31] & ERGOKEEB_CAP2_CAD_MODE) != 0);

    // SET_CAD_CONFIG: SolidWorks (2), invert orbit Y + pan, 220ms
    uint8_t set_pkt[32] = {0};
    set_pkt[0] = ERGOKEEB_HID_CMD_ID;
    set_pkt[1] = EK_HID_SET_CAD_CONFIG;
    set_pkt[2] = 1; // save
    set_pkt[3] = 2;
    set_pkt[4] = (uint8_t)(ERGOKEEB_CADFLAG_INVERT_ORBIT_Y | ERGOKEEB_CADFLAG_INVERT_PAN);
    ergokeeb_write_u16_le(&set_pkt[5], 220);
    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert(set_pkt[2] == EK_HID_OK && g_mock_cad_save_count == 1);
    assert(ergokeeb_cad_config_is_valid(&g_mock_cad_eeprom));

    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_CAD_CONFIG};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert(get_pkt[2] == EK_HID_OK && get_pkt[3] == 2 && ergokeeb_read_u16_le(&get_pkt[5]) == 220);
    assert((get_pkt[4] & (ERGOKEEB_CADFLAG_INVERT_ORBIT_Y | ERGOKEEB_CADFLAG_INVERT_PAN)) == (ERGOKEEB_CADFLAG_INVERT_ORBIT_Y | ERGOKEEB_CADFLAG_INVERT_PAN));

    // RESET_DEFAULTS restores Fusion 360 (0), 140ms
    uint8_t rst_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_RESET_DEFAULTS};
    assert(ergokeeb_webhid_handle_packet(rst_pkt, 32, &ctx) == true);
    assert(cad.profile == 0 && cad.release_ms == 140 && g_mock_cad_save_count == 2);
}

static ergokeeb_orient_eeprom_t g_mock_orient_eeprom;
static int                      g_mock_orient_save_count = 0;

static void mock_save_orient(const ergokeeb_orient_eeprom_t *o) {
    g_mock_orient_eeprom = *o;
    g_mock_orient_save_count++;
}
static void mock_load_orient_defaults(ergokeeb_orient_eeprom_t *o) {
    o->magic        = ERGOKEEB_ORIENT_MAGIC;
    o->left_orient  = ergokeeb_pack_orient(1, false, true);  // 90° + Invert Y
    o->right_orient = ergokeeb_pack_orient(3, false, true);  // 270° + Invert Y
}

static void test_sensor_orient_transform_and_webhid(void) {
    // 1. Identity fast-path (target == baked) leaves (x, y) untouched
    int16_t x = 15, y = -23;
    uint8_t baked_90y = ergokeeb_pack_orient(1, false, true);
    ergokeeb_apply_sensor_orient(&x, &y, baked_90y, baked_90y);
    assert(x == 15 && y == -23);

    // 2. Roundtrip every (baked -> raw -> target) pair across all 4 rotations & inv flags
    for (uint8_t br = 0; br < 4; br++) {
        for (uint8_t bi = 0; bi < 4; bi++) {
            uint8_t b = ergokeeb_pack_orient(br, (bi & 1) != 0, (bi & 2) != 0);
            // Compute QMK baked output from raw (11, -7)
            int16_t rx = 11, ry = -7;
            int16_t bx = rx, by = ry;
            ergokeeb_apply_sensor_orient(&bx, &by, ergokeeb_pack_orient(0, false, false), b);
            // Undoing baked back to 0° must recover exact raw (11, -7)
            int16_t ux = bx, uy = by;
            ergokeeb_apply_sensor_orient(&ux, &uy, b, ergokeeb_pack_orient(0, false, false));
            assert(ux == rx && uy == ry);
        }
    }

    // 3. Changing from baked 90°+InvY to 270°+InvX matches direct raw->270°+InvX
    int16_t a_x = 13, a_y = -5;
    uint8_t target = ergokeeb_pack_orient(3, true, false);
    ergokeeb_apply_sensor_orient(&a_x, &a_y, ergokeeb_pack_orient(0, false, false), baked_90y);
    ergokeeb_apply_sensor_orient(&a_x, &a_y, baked_90y, target);
    int16_t d_x = 13, d_y = -5;
    ergokeeb_apply_sensor_orient(&d_x, &d_y, ergokeeb_pack_orient(0, false, false), target);
    assert(a_x == d_x && a_y == d_y);

    // 4. Clamping safety on -128 inversion
    int16_t cx = -128, cy = -128;
    ergokeeb_apply_sensor_orient(&cx, &cy, ergokeeb_pack_orient(0, false, false), ergokeeb_pack_orient(0, true, true));
    assert(cx == 127 && cy == 127);

    // 5. WebHID GET_INFO, SET_ORIENT, GET_ORIENT, RESET_DEFAULTS, & EEPROM bounds
    assert(sizeof(ergokeeb_orient_eeprom_t) == 4);
    assert(ERGOKEEB_ORIENT_EEPROM_OFFSET + sizeof(ergokeeb_orient_eeprom_t) <= 128);

    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    ergokeeb_orient_eeprom_t        ori;
    mock_load_orient_defaults(&ori);
    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;
    g_mock_orient_save_count = 0;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
        .capabilities_ext = ERGOKEEB_CAP2_SENSOR_ORIENT,
        .orient_cfg = &ori,
        .save_orient_eeprom = mock_save_orient,
        .load_orient_defaults = mock_load_orient_defaults,
    };

    uint8_t info_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(info_pkt, 32, &ctx) == true);
    assert((info_pkt[31] & ERGOKEEB_CAP2_SENSOR_ORIENT) != 0);

    uint8_t set_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_SET_ORIENT, 1, ergokeeb_pack_orient(2, true, false), ergokeeb_pack_orient(0, false, true)};
    assert(ergokeeb_webhid_handle_packet(set_pkt, 32, &ctx) == true);
    assert(set_pkt[2] == EK_HID_OK && g_mock_orient_save_count == 1);
    assert(ergokeeb_orient_is_valid(&g_mock_orient_eeprom));

    uint8_t get_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_ORIENT};
    assert(ergokeeb_webhid_handle_packet(get_pkt, 32, &ctx) == true);
    assert(get_pkt[2] == EK_HID_OK);
    assert(get_pkt[3] == ergokeeb_pack_orient(2, true, false));
    assert(get_pkt[4] == ergokeeb_pack_orient(0, false, true));

    uint8_t rst_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_RESET_DEFAULTS};
    assert(ergokeeb_webhid_handle_packet(rst_pkt, 32, &ctx) == true);
    assert(ori.left_orient == ergokeeb_pack_orient(1, false, true));
    assert(ori.right_orient == ergokeeb_pack_orient(3, false, true));
    assert(g_mock_orient_save_count == 2);
}

static void test_webhid_live_oled_streaming(void) {
    ergokeeb_side_scroll_config_t   lcfg = default_cfg();
    ergokeeb_side_scroll_config_t   rcfg = default_cfg();
    ergokeeb_dual_trackball_state_t st   = default_state();
    ergokeeb_live_oled_state_t      lo;
    memset(&lo, 0, sizeof(lo));

    bool     am_en = true, sc_am = false;
    uint8_t  am_layer = 4, am_thresh = 10;
    uint16_t am_time = 650;

    ergokeeb_webhid_ctx_t ctx = {
        .left_cfg = &lcfg, .right_cfg = &rcfg, .tb_state = &st,
        .am_enabled = &am_en, .am_layer = &am_layer, .am_timeout_ms = &am_time,
        .am_threshold = &am_thresh, .scroll_triggers_am = &sc_am,
        .layer_count = 6, .model_name = "EKCorne TB",
        .get_active_layer = mock_get_layer, .apply_hardware = mock_apply_hw,
        .save_eeprom = mock_save_ee, .load_defaults = mock_load_defaults,
        .capabilities_ext = ERGOKEEB_CAP2_LIVE_OLED,
        .live_oled = &lo,
    };

    // GET_INFO advertises ERGOKEEB_CAP2_LIVE_OLED
    uint8_t info_pkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_GET_INFO};
    assert(ergokeeb_webhid_handle_packet(info_pkt, 32, &ctx) == true);
    assert((info_pkt[31] & ERGOKEEB_CAP2_LIVE_OLED) != 0);

    // Stream frame 0 across 22 chunks (512 bytes total)
    uint8_t expected[512];
    for (int i = 0; i < 512; i++) expected[i] = (uint8_t)((i * 7 + 3) & 0xFF);
    for (int c = 0; c < 22; c++) {
        uint8_t wpkt[32] = {0};
        wpkt[0] = ERGOKEEB_HID_CMD_ID;
        wpkt[1] = EK_HID_WRITE_DISPLAY_CHUNK;
        wpkt[2] = 0; // frame_idx
        wpkt[3] = (uint8_t)c;
        ergokeeb_write_u16_le(&wpkt[4], 150);
        int off = c * ERGOKEEB_LIVE_OLED_CHUNK_BYTES;
        int len = (off + ERGOKEEB_LIVE_OLED_CHUNK_BYTES <= 512) ? ERGOKEEB_LIVE_OLED_CHUNK_BYTES : (512 - off);
        memcpy(&wpkt[6], &expected[off], (size_t)len);
        assert(ergokeeb_webhid_handle_packet(wpkt, 32, &ctx) == true);
        assert(wpkt[2] == EK_HID_OK);
    }
    assert(lo.frame_delays[0] == 150);
    assert(memcmp(lo.frames[0], expected, 512) == 0);

    // SET_DISPLAY_CFG: enabled, per_layer (mode=2), both sides (side=2), 2 items, slide_ms=3000
    uint8_t cpkt[32] = {0};
    cpkt[0] = ERGOKEEB_HID_CMD_ID;
    cpkt[1] = EK_HID_SET_DISPLAY_CFG;
    cpkt[2] = (uint8_t)(0x01 | (2 << 1) | (2 << 3));
    cpkt[3] = 2;    // item_count
    cpkt[4] = 0;    // active_item
    cpkt[5] = 0xFF; // fallback = -1 (HUD)
    ergokeeb_write_u16_le(&cpkt[6], 3000);
    cpkt[8 + 0] = 0;    // L0 -> item 0
    cpkt[8 + 1] = 1;    // L1 -> item 1
    cpkt[8 + 2] = 0xFF; // L2 -> -1 (HUD)
    cpkt[16 + 0] = 0; cpkt[24 + 0] = 1;
    cpkt[16 + 1] = 1; cpkt[24 + 1] = 2;
    assert(ergokeeb_webhid_handle_packet(cpkt, 32, &ctx) == true);
    assert(cpkt[2] == EK_HID_OK);
    assert(lo.enabled == true && lo.play_mode == 2 && lo.side == 2);
    assert(lo.item_count == 2 && lo.fallback_item == -1 && lo.slide_ms == 3000);
    assert(lo.layer_map[0] == 0 && lo.layer_map[1] == 1 && lo.layer_map[2] == -1);
    assert(lo.item_start[1] == 1 && lo.item_frames[1] == 2);

    // CLEAR_DISPLAY_MEDIA
    uint8_t clrpkt[32] = {ERGOKEEB_HID_CMD_ID, EK_HID_CLEAR_DISPLAY_MEDIA};
    assert(ergokeeb_webhid_handle_packet(clrpkt, 32, &ctx) == true);
    assert(clrpkt[2] == EK_HID_OK && lo.enabled == false && lo.item_count == 0);
}

int main(void) {
    printf("Running ErgoKeeb rev4_1_trackball_dual 4-mode & WebHID unit tests...\n");
    RUN_TEST(test_left_scroll_zeros_cursor_and_preserves_right);
    RUN_TEST(test_fractional_accumulator_smoothness);
    RUN_TEST(test_scroll_inversion_flags);
    RUN_TEST(test_horizontal_scroll_disable);
    RUN_TEST(test_axis_lock_prevents_diagonal_drift);
    RUN_TEST(test_scroll_toggle_switches_to_cursor_mode);
    RUN_TEST(test_both_cursor_and_scroll_mode);
    RUN_TEST(test_disabled_mode_blocks_motion_preserves_buttons);
    RUN_TEST(test_per_layer_all_four_modes_on_right);
    RUN_TEST(test_per_layer_left_override_clears_accum_on_transition);
    RUN_TEST(test_both_sides_independent_modes_simultaneously);
    RUN_TEST(test_clamping_extreme_bursts);
    RUN_TEST(test_cpi_adjustment_and_snipe);
    RUN_TEST(test_webhid_get_info_packet);
    RUN_TEST(test_webhid_set_and_get_core_config_roundtrip);
    RUN_TEST(test_webhid_set_and_get_layer_modes_both_sides);
    RUN_TEST(test_webhid_reset_and_coexistence_with_vial);
    RUN_TEST(test_auto_mouse_layer_does_not_shadow_layer1_scroll);
    RUN_TEST(test_am_two_key_toggle_state_machine);
    RUN_TEST(test_webhid_am_two_key_toggle_roundtrip);
    RUN_TEST(test_webhid_trackpad_flags_roundtrip);
    RUN_TEST(test_webhid_layer_rgb_roundtrip_and_reset);
    RUN_TEST(test_arrow_keys_mode_and_clamping);
    RUN_TEST(test_webhid_layer_cpi_roundtrip_and_reset);
    RUN_TEST(test_cad_profiles_chords);
    RUN_TEST(test_cad_auto_hold_drag_lifecycle);
    RUN_TEST(test_cad_single_side_button_clear_no_stuck);
    RUN_TEST(test_cad_both_sides_orbit_zoom_arbitration);
    RUN_TEST(test_cad_orbit_only_mode);
    RUN_TEST(test_webhid_cad_config_roundtrip_and_reset);
    RUN_TEST(test_sensor_orient_transform_and_webhid);
    RUN_TEST(test_webhid_live_oled_streaming);
    printf("All %d tests passed!\n", tests_passed);
    return 0;
}
