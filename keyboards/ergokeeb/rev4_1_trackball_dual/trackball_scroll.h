// Copyright 2026 ErgoKeeb
// SPDX-License-Identifier: GPL-2.0-or-later

#pragma once

#include <stdbool.h>
#include <stdint.h>

typedef enum {
    ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL = 0, // Specified layers force scroll mode
    ERGOKEEB_LAYER_SCROLL_FORCE_CURSOR = 1, // Specified layers disable scroll (force cursor mode)
} ergokeeb_layer_scroll_action_t;

typedef struct {
    float                          divisor_h;
    float                          divisor_v;
    bool                           invert_h;
    bool                           invert_v;
    bool                           horizontal_enable;
    bool                           axis_lock;
    bool                           layer_rule_enable;
    uint16_t                       layer_mask; // bit N corresponds to layer N (0..15)
    ergokeeb_layer_scroll_action_t layer_action;
} ergokeeb_side_scroll_config_t;

typedef struct {
    float accum_x;
    float accum_y;
    bool  scroll_enabled;        // Default / runtime-toggled scroll mode for this side
    bool  last_effective_scroll; // Tracks mode transitions to clear stale accumulators
} ergokeeb_side_scroll_state_t;

typedef struct {
    ergokeeb_side_scroll_state_t left;
    ergokeeb_side_scroll_state_t right;
    bool                         snipe_active;
    uint16_t                     left_cpi;
    uint16_t                     right_cpi;
    uint16_t                     snipe_cpi;
    uint16_t                     cpi_step;
} ergokeeb_dual_trackball_state_t;

typedef struct {
    int16_t x;
    int16_t y;
    int16_t h;
    int16_t v;
    uint8_t buttons;
} ergokeeb_trackball_deltas_t;

static inline int16_t ergokeeb_clamp_i16(int32_t value, int16_t min_val, int16_t max_val) {
    if (value < min_val) {
        return min_val;
    }
    if (value > max_val) {
        return max_val;
    }
    return (int16_t)value;
}

static inline uint16_t ergokeeb_clamp_cpi(int32_t value) {
    if (value < 100) {
        return 100;
    }
    if (value > 16000) {
        return 16000;
    }
    // PMW3389 supports 50 CPI increments
    return (uint16_t)(((value + 25) / 50) * 50);
}

static inline void ergokeeb_side_reset_accum(ergokeeb_side_scroll_state_t *side) {
    side->accum_x = 0.0f;
    side->accum_y = 0.0f;
}

static inline void ergokeeb_side_toggle_scroll(ergokeeb_side_scroll_state_t *side) {
    side->scroll_enabled = !side->scroll_enabled;
    ergokeeb_side_reset_accum(side);
}

static inline uint16_t ergokeeb_cpi_adjust(ergokeeb_dual_trackball_state_t *state, int16_t delta) {
    int32_t next     = (int32_t)state->right_cpi + (int32_t)delta;
    state->right_cpi = ergokeeb_clamp_cpi(next);
    return state->snipe_active ? state->snipe_cpi : state->right_cpi;
}

/**
 * Determine whether scroll mode is currently active for a trackball side,
 * considering its base/toggled mode AND any layer-specific scroll override.
 */
static inline bool ergokeeb_is_side_scroll_active(const ergokeeb_side_scroll_state_t *side, const ergokeeb_side_scroll_config_t *cfg, uint8_t active_layer) {
    bool scroll = side->scroll_enabled;
    if (cfg->layer_rule_enable && active_layer < 16 && ((cfg->layer_mask & (uint16_t)(1U << active_layer)) != 0)) {
        scroll = (cfg->layer_action == ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL);
    }
    return scroll;
}

/**
 * Process a single trackball side (Left OR Right).
 * When scroll mode is active for this side on the current layer:
 *   - Converts (x, y) motion into smoothed (h, v) scroll ticks using
 *     floating-point fractional accumulators.
 *   - Clears (x, y) so this side never moves the cursor while scrolling.
 * When scroll mode is inactive:
 *   - Passes (x, y) through untouched as cursor movement.
 */
static inline void ergokeeb_process_trackball_side(ergokeeb_side_scroll_state_t *side, const ergokeeb_side_scroll_config_t *cfg, ergokeeb_trackball_deltas_t *deltas, uint8_t active_layer) {
    bool scroll_active = ergokeeb_is_side_scroll_active(side, cfg, active_layer);

    // Clear residual fractional ticks whenever transitioning between scroll & cursor modes
    if (scroll_active != side->last_effective_scroll) {
        ergokeeb_side_reset_accum(side);
        side->last_effective_scroll = scroll_active;
    }

    if (!scroll_active) {
        return;
    }

    int16_t dx = deltas->x;
    int16_t dy = deltas->y;

    if (cfg->axis_lock && dx != 0 && dy != 0) {
        int16_t ax = dx < 0 ? (int16_t)-dx : dx;
        int16_t ay = dy < 0 ? (int16_t)-dy : dy;
        if (ax > ay) {
            dy = 0;
        } else {
            dx = 0;
        }
    }

    float div_h = cfg->divisor_h > 0.0f ? cfg->divisor_h : 1.0f;
    float div_v = cfg->divisor_v > 0.0f ? cfg->divisor_v : 1.0f;

    if (cfg->horizontal_enable) {
        side->accum_x += (float)dx / div_h;
    } else {
        side->accum_x = 0.0f;
    }
    side->accum_y += (float)dy / div_v;

    int32_t h_ticks = (int32_t)side->accum_x;
    int32_t v_ticks = (int32_t)side->accum_y;

    side->accum_x -= (float)h_ticks;
    side->accum_y -= (float)v_ticks;

    int32_t h_out = cfg->invert_h ? -h_ticks : h_ticks;
    int32_t v_out = cfg->invert_v ? -v_ticks : v_ticks;

    deltas->h = ergokeeb_clamp_i16((int32_t)deltas->h + h_out, -127, 127);
    deltas->v = ergokeeb_clamp_i16((int32_t)deltas->v + v_out, -127, 127);
    deltas->x = 0;
    deltas->y = 0;
}

/**
 * Pure report-combiner helper for unit testing alongside ergokeeb_process_trackball_side.
 * Mirrors QMK's pointing_device_combine_reports().
 */
static inline ergokeeb_trackball_deltas_t ergokeeb_combine_reports(ergokeeb_trackball_deltas_t left, ergokeeb_trackball_deltas_t right) {
    ergokeeb_trackball_deltas_t out;
    out.x       = ergokeeb_clamp_i16((int32_t)left.x + (int32_t)right.x, -127, 127);
    out.y       = ergokeeb_clamp_i16((int32_t)left.y + (int32_t)right.y, -127, 127);
    out.h       = ergokeeb_clamp_i16((int32_t)left.h + (int32_t)right.h, -127, 127);
    out.v       = ergokeeb_clamp_i16((int32_t)left.v + (int32_t)right.v, -127, 127);
    out.buttons = left.buttons | right.buttons;
    return out;
}
