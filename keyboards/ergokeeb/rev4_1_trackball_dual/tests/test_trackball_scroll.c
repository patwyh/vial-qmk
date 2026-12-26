// Unit tests for ErgoKeeb rev4_1_trackball_dual dual-side & layer-based scroll engine
#include <assert.h>
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#include "../trackball_scroll.h"

static int tests_passed = 0;

#define RUN_TEST(fn)                                    \
    do {                                                \
        fn();                                           \
        tests_passed++;                                 \
        printf("  [PASS] %s\n", #fn);                   \
    } while (0)

static ergokeeb_side_scroll_config_t default_cfg(void) {
    ergokeeb_side_scroll_config_t c = {
        .divisor_h         = 24.0f,
        .divisor_v         = 24.0f,
        .invert_h          = false,
        .invert_v          = true,
        .horizontal_enable = true,
        .axis_lock         = false,
        .layer_rule_enable = false,
        .layer_mask        = 0x0000,
        .layer_action      = ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL,
    };
    return c;
}

static ergokeeb_dual_trackball_state_t default_state(void) {
    ergokeeb_dual_trackball_state_t s = {
        .left = {
            .accum_x               = 0.0f,
            .accum_y               = 0.0f,
            .scroll_enabled        = true,
            .last_effective_scroll = true,
        },
        .right = {
            .accum_x               = 0.0f,
            .accum_y               = 0.0f,
            .scroll_enabled        = false,
            .last_effective_scroll = false,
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
    ergokeeb_side_scroll_config_t cfg   = default_cfg();
    cfg.invert_v                        = false;
    cfg.invert_h                        = true;
    ergokeeb_dual_trackball_state_t st  = default_state();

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
    assert(st.left.scroll_enabled == false);
    assert(st.left.accum_x == 0.0f && st.left.accum_y == 0.0f);

    ergokeeb_trackball_deltas_t d2 = {.x = 15, .y = -20};
    ergokeeb_process_trackball_side(&st.left, &cfg, &d2, 0);
    assert(d2.x == 15 && d2.y == -20);
    assert(d2.h == 0 && d2.v == 0);

    ergokeeb_side_toggle_scroll(&st.left);
    assert(st.left.scroll_enabled == true);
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
    assert(state.right_cpi == 100);

    assert(ergokeeb_cpi_adjust(&state, 20000) == 16000);
    assert(state.right_cpi == 16000);

    state.right_cpi    = 1000;
    state.snipe_active = true;
    assert(ergokeeb_cpi_adjust(&state, 200) == 400);
    assert(state.right_cpi == 1200);
}

static void test_right_trackball_layer_force_scroll(void) {
    // Right trackball is cursor by default, but becomes scroll on Layer 1 and Layer 3
    ergokeeb_side_scroll_config_t rcfg = default_cfg();
    rcfg.layer_rule_enable             = true;
    rcfg.layer_mask                    = (uint16_t)((1U << 1) | (1U << 3));
    rcfg.layer_action                  = ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL;

    ergokeeb_dual_trackball_state_t st = default_state();

    // On Layer 0: moves cursor normally
    ergokeeb_trackball_deltas_t r0 = {.x = 24, .y = 24};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &r0, 0);
    assert(r0.x == 24 && r0.y == 24 && r0.h == 0 && r0.v == 0);

    // On Layer 1: automatically switches to scroll
    ergokeeb_trackball_deltas_t r1 = {.x = 24, .y = 48};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &r1, 1);
    assert(r1.x == 0 && r1.y == 0 && r1.h == 1 && r1.v == -2);

    // Partial accumulation on Layer 3 then returning to Layer 0 clears stale accumulator
    ergokeeb_trackball_deltas_t r3 = {.x = 0, .y = 12};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &r3, 3);
    assert(st.right.accum_y > 0.4f);

    ergokeeb_trackball_deltas_t r_back = {.x = 5, .y = 5};
    ergokeeb_process_trackball_side(&st.right, &rcfg, &r_back, 0);
    assert(r_back.x == 5 && r_back.y == 5);
    assert(st.right.accum_y == 0.0f);
}

static void test_left_trackball_layer_disable_scroll(void) {
    // Left trackball is scroll by default, EXCEPT disabled (cursor) on Layer 4 (_MOUSE)
    ergokeeb_side_scroll_config_t lcfg = default_cfg();
    lcfg.layer_rule_enable             = true;
    lcfg.layer_mask                    = (uint16_t)(1U << 4);
    lcfg.layer_action                  = ERGOKEEB_LAYER_SCROLL_FORCE_CURSOR;

    ergokeeb_dual_trackball_state_t st = default_state();

    // Layer 0: scrolls
    ergokeeb_trackball_deltas_t l0 = {.x = 0, .y = 24};
    ergokeeb_process_trackball_side(&st.left, &lcfg, &l0, 0);
    assert(l0.x == 0 && l0.y == 0 && l0.v == -1);

    // Layer 4: scroll disabled -> moves cursor
    ergokeeb_trackball_deltas_t l4 = {.x = 18, .y = -9};
    ergokeeb_process_trackball_side(&st.left, &lcfg, &l4, 4);
    assert(l4.x == 18 && l4.y == -9 && l4.h == 0 && l4.v == 0);

    // Back to Layer 0: scrolls again
    ergokeeb_trackball_deltas_t l_back = {.x = 0, .y = -24};
    ergokeeb_process_trackball_side(&st.left, &lcfg, &l_back, 0);
    assert(l_back.x == 0 && l_back.y == 0 && l_back.v == 1);
}

static void test_both_sides_independent_scroll_simultaneously(void) {
    ergokeeb_side_scroll_config_t lcfg = default_cfg();
    lcfg.divisor_v                     = 24.0f;
    lcfg.invert_v                      = true;

    ergokeeb_side_scroll_config_t rcfg = default_cfg();
    rcfg.divisor_v                     = 12.0f;
    rcfg.invert_v                      = false;
    rcfg.layer_rule_enable             = true;
    rcfg.layer_mask                    = (uint16_t)(1U << 2);
    rcfg.layer_action                  = ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL;

    ergokeeb_dual_trackball_state_t st = default_state();

    // On Layer 2: both sides scroll with their own independent settings
    ergokeeb_trackball_deltas_t left  = {.x = 24, .y = 24};  // h=+1, v=-1
    ergokeeb_trackball_deltas_t right = {.x = 0, .y = 36};   // h=0,  v=+3 (div 12, invert=false)

    ergokeeb_process_trackball_side(&st.left, &lcfg, &left, 2);
    ergokeeb_process_trackball_side(&st.right, &rcfg, &right, 2);
    ergokeeb_trackball_deltas_t combined = ergokeeb_combine_reports(left, right);

    assert(combined.x == 0 && combined.y == 0);
    assert(combined.h == 1);
    assert(combined.v == 2); // -1 + 3 = +2
}

int main(void) {
    printf("Running ErgoKeeb rev4_1_trackball_dual dual-side scroll unit tests...\n");
    RUN_TEST(test_left_scroll_zeros_cursor_and_preserves_right);
    RUN_TEST(test_fractional_accumulator_smoothness);
    RUN_TEST(test_scroll_inversion_flags);
    RUN_TEST(test_horizontal_scroll_disable);
    RUN_TEST(test_axis_lock_prevents_diagonal_drift);
    RUN_TEST(test_scroll_toggle_switches_to_cursor_mode);
    RUN_TEST(test_clamping_extreme_bursts);
    RUN_TEST(test_cpi_adjustment_and_snipe);
    RUN_TEST(test_right_trackball_layer_force_scroll);
    RUN_TEST(test_left_trackball_layer_disable_scroll);
    RUN_TEST(test_both_sides_independent_scroll_simultaneously);
    printf("All %d tests passed!\n", tests_passed);
    return 0;
}
