// Copyright 2026 ErgoKeeb
// SPDX-License-Identifier: GPL-2.0-or-later

#pragma once
#ifndef ERGOKEEB_TRACKBALL_SCROLL_H
#define ERGOKEEB_TRACKBALL_SCROLL_H

#include <stdbool.h>
#include <stdint.h>

#define ERGOKEEB_MAX_LAYERS 16

typedef enum {
    ERGOKEEB_TB_MODE_CURSOR    = 0,    // Cursor movement only
    ERGOKEEB_TB_MODE_SCROLL    = 1,    // Scroll only (cursor zeroed)
    ERGOKEEB_TB_MODE_BOTH      = 2,    // Both cursor movement and scroll simultaneously
    ERGOKEEB_TB_MODE_DISABLED  = 3,    // Trackball movement disabled (buttons preserved)
    ERGOKEEB_TB_MODE_ARROWS    = 4,    // Direction/Arrow keys mode (Left/Right/Up/Down taps)
    ERGOKEEB_TB_MODE_CAD_ORBIT      = 5,    // CAD 3D Orbit (L/R) + Zoom (U/D) auto-hold
    ERGOKEEB_TB_MODE_CAD_PAN        = 6,    // CAD 3D Auto-Hold Pan drag
    ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY = 7,    // CAD 3D Full 2D Auto-Hold Orbit (no zoom)
    ERGOKEEB_TB_MODE_INHERIT        = 0xFF, // Layer table sentinel: inherit side's default mode
} ergokeeb_tb_mode_t;

static inline bool ergokeeb_mode_is_cad(ergokeeb_tb_mode_t mode) {
    return mode == ERGOKEEB_TB_MODE_CAD_ORBIT || mode == ERGOKEEB_TB_MODE_CAD_PAN || mode == ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY;
}

// CAD mouse button bits (matches QMK report_mouse_t.buttons)
#define ERGOKEEB_MBTN_LEFT   (1U << 0)
#define ERGOKEEB_MBTN_RIGHT  (1U << 1)
#define ERGOKEEB_MBTN_MIDDLE (1U << 2)

// CAD modifier bits
#define ERGOKEEB_CAD_MOD_SHIFT (1U << 0)
#define ERGOKEEB_CAD_MOD_CTRL  (1U << 1)
#define ERGOKEEB_CAD_MOD_ALT   (1U << 2)

// CAD config flags (bit 7 = valid sentinel)
#define ERGOKEEB_CADFLAG_INVERT_ORBIT_Y (1U << 0)
#define ERGOKEEB_CADFLAG_INVERT_ORBIT_X (1U << 1)
#define ERGOKEEB_CADFLAG_INVERT_PAN     (1U << 2)
#define ERGOKEEB_CADFLAG_VALID          (1U << 7)
#define ERGOKEEB_CADFLAG_MASK           (ERGOKEEB_CADFLAG_INVERT_ORBIT_Y | ERGOKEEB_CADFLAG_INVERT_ORBIT_X | ERGOKEEB_CADFLAG_INVERT_PAN | ERGOKEEB_CADFLAG_VALID)

#define ERGOKEEB_CAD_PROFILE_MAX   6
#define ERGOKEEB_CAD_MOD_SETTLE_MS 12U
#define ERGOKEEB_CAD_BTN_PRIME_MS  10U
#define ERGOKEEB_CAD_REL_MOD_MS    10U
#define ERGOKEEB_CAD_DETECT_THRESH 4

typedef enum {
    ERGOKEEB_CAD_GESTURE_IDLE  = 0,
    ERGOKEEB_CAD_GESTURE_ORBIT = 1,
    ERGOKEEB_CAD_GESTURE_ZOOM  = 2,
    ERGOKEEB_CAD_GESTURE_PAN   = 3,
} ergokeeb_cad_gesture_t;

typedef enum {
    ERGOKEEB_CAD_PHASE_IDLE       = 0,
    ERGOKEEB_CAD_PHASE_MOD_SETTLE = 1,
    ERGOKEEB_CAD_PHASE_BTN_PRIME  = 2,
    ERGOKEEB_CAD_PHASE_DRAG       = 3,
    ERGOKEEB_CAD_PHASE_REL_WAIT   = 4,
} ergokeeb_cad_phase_t;

typedef struct {
    uint8_t buttons;
    uint8_t mods;
} ergokeeb_cad_chord_t;

typedef struct {
    bool     active;
    uint8_t  gesture;
    uint8_t  phase;
    uint8_t  buttons;
    uint8_t  mods;
    uint16_t last_ms;
    uint16_t phase_ms;
    int16_t  detect_x;
    int16_t  detect_y;
    float    zoom_accum;
} ergokeeb_cad_drag_state_t;

typedef struct {
    uint8_t press_mods;
    uint8_t release_mods;
    uint8_t hold_buttons;
    int8_t  zoom_v;
    bool    zero_xy;
} ergokeeb_cad_drag_step_out_t;

static inline ergokeeb_cad_chord_t ergokeeb_get_cad_chord(uint8_t profile, bool is_pan) {
    ergokeeb_cad_chord_t out = {0, 0};
    switch (profile) {
        case 0: // Fusion 360 / AutoCAD
            out.buttons = ERGOKEEB_MBTN_MIDDLE;
            out.mods    = is_pan ? 0 : ERGOKEEB_CAD_MOD_SHIFT;
            break;
        case 1: // Blender
            out.buttons = ERGOKEEB_MBTN_MIDDLE;
            out.mods    = is_pan ? ERGOKEEB_CAD_MOD_SHIFT : 0;
            break;
        case 2: // SolidWorks
            out.buttons = ERGOKEEB_MBTN_MIDDLE;
            out.mods    = is_pan ? ERGOKEEB_CAD_MOD_CTRL : 0;
            break;
        case 3: // Onshape / Tinkercad
            out.buttons = is_pan ? ERGOKEEB_MBTN_MIDDLE : ERGOKEEB_MBTN_RIGHT;
            out.mods    = 0;
            break;
        case 4: // FreeCAD (CAD style)
            out.buttons = is_pan ? ERGOKEEB_MBTN_MIDDLE : (uint8_t)(ERGOKEEB_MBTN_MIDDLE | ERGOKEEB_MBTN_LEFT);
            out.mods    = 0;
            break;
        case 5: // Rhino / KiCad 3D
            out.buttons = ERGOKEEB_MBTN_RIGHT;
            out.mods    = is_pan ? ERGOKEEB_CAD_MOD_SHIFT : 0;
            break;
        case 6: // Maya / Alias
            out.buttons = is_pan ? ERGOKEEB_MBTN_MIDDLE : ERGOKEEB_MBTN_LEFT;
            out.mods    = ERGOKEEB_CAD_MOD_ALT;
            break;
        default:
            out.buttons = ERGOKEEB_MBTN_MIDDLE;
            out.mods    = is_pan ? 0 : ERGOKEEB_CAD_MOD_SHIFT;
            break;
    }
    return out;
}

static inline void ergokeeb_cad_state_clear(ergokeeb_cad_drag_state_t *st) {
    st->active     = false;
    st->gesture    = ERGOKEEB_CAD_GESTURE_IDLE;
    st->phase      = ERGOKEEB_CAD_PHASE_IDLE;
    st->buttons    = 0;
    st->mods       = 0;
    st->detect_x   = 0;
    st->detect_y   = 0;
    st->zoom_accum = 0.0f;
}

static inline int8_t ergokeeb_cad_zoom_ticks(ergokeeb_cad_drag_state_t *st, int16_t dy, float zoom_divisor, bool zoom_invert) {
    float div_v = zoom_divisor > 0.0f ? zoom_divisor : 24.0f;
    st->zoom_accum += (float)dy / div_v;
    int32_t v_ticks = (int32_t)st->zoom_accum;
    st->zoom_accum -= (float)v_ticks;
    int32_t v_out = zoom_invert ? -v_ticks : v_ticks;
    if (v_out < -127) return -127;
    if (v_out > 127) return 127;
    return (int8_t)v_out;
}

static inline ergokeeb_cad_drag_step_out_t ergokeeb_cad_drag_step(
    ergokeeb_cad_drag_state_t *st,
    uint8_t                    profile,
    uint16_t                   release_ms,
    float                      zoom_divisor,
    bool                       zoom_invert,
    bool                       cad_mode_active,
    bool                       is_pan_mode,
    bool                       allow_zoom,
    int16_t                    dx,
    int16_t                    dy,
    bool                       interrupt_by_other_cursor,
    uint16_t                   now_ms
) {
    ergokeeb_cad_drag_step_out_t out = {0, 0, 0, 0, false};

    // Forced reset when leaving CAD mode or interrupted by opposite cursor ball
    if (!cad_mode_active || interrupt_by_other_cursor) {
        if (st->mods != 0) {
            out.release_mods = st->mods;
        }
        ergokeeb_cad_state_clear(st);
        return out;
    }

    bool has_motion = (dx != 0 || dy != 0);

    // Timed modifier release tail after button release (prevents CAD chord race)
    if (st->phase == ERGOKEEB_CAD_PHASE_REL_WAIT) {
        out.hold_buttons = 0;
        out.zero_xy      = true;
        if ((uint16_t)(now_ms - st->phase_ms) >= ERGOKEEB_CAD_REL_MOD_MS) {
            out.release_mods = st->mods;
            ergokeeb_cad_state_clear(st);
        }
        return out;
    }

    if (st->gesture == ERGOKEEB_CAD_GESTURE_IDLE) {
        if (!has_motion) {
            if ((st->detect_x != 0 || st->detect_y != 0) && (uint16_t)(now_ms - st->last_ms) >= release_ms) {
                st->detect_x = 0;
                st->detect_y = 0;
            }
            return out;
        }

        if (is_pan_mode || !allow_zoom) {
            // CAD Pan or full-2D CAD Orbit Only: engage immediately on any motion
            ergokeeb_cad_chord_t chord = ergokeeb_get_cad_chord(profile, is_pan_mode);
            st->active     = true;
            st->gesture    = is_pan_mode ? ERGOKEEB_CAD_GESTURE_PAN : ERGOKEEB_CAD_GESTURE_ORBIT;
            st->buttons    = chord.buttons;
            st->mods       = chord.mods;
            st->last_ms    = now_ms;
            st->phase_ms   = now_ms;
            st->detect_x   = 0;
            st->detect_y   = 0;
            st->zoom_accum = 0.0f;
            if (chord.mods != 0) {
                st->phase      = ERGOKEEB_CAD_PHASE_MOD_SETTLE;
                out.press_mods = chord.mods;
            } else {
                st->phase        = ERGOKEEB_CAD_PHASE_BTN_PRIME;
                out.hold_buttons = chord.buttons;
            }
            out.zero_xy = true;
            return out;
        }

        // Orbit+Zoom mode: accumulate initial vector to lock axis cleanly
        int32_t next_x = (int32_t)st->detect_x + (int32_t)dx;
        int32_t next_y = (int32_t)st->detect_y + (int32_t)dy;
        st->detect_x   = (next_x < -32767) ? -32767 : (next_x > 32767 ? 32767 : (int16_t)next_x);
        st->detect_y   = (next_y < -32767) ? -32767 : (next_y > 32767 ? 32767 : (int16_t)next_y);
        st->last_ms    = now_ms;
        out.zero_xy    = true;

        int32_t ax = st->detect_x < 0 ? -(int32_t)st->detect_x : (int32_t)st->detect_x;
        int32_t ay = st->detect_y < 0 ? -(int32_t)st->detect_y : (int32_t)st->detect_y;
        if (ax + ay < ERGOKEEB_CAD_DETECT_THRESH) {
            return out;
        }

        if (ax >= ay) {
            // Horizontal dominant -> Auto-Hold Orbit
            ergokeeb_cad_chord_t chord = ergokeeb_get_cad_chord(profile, false);
            st->active     = true;
            st->gesture    = ERGOKEEB_CAD_GESTURE_ORBIT;
            st->buttons    = chord.buttons;
            st->mods       = chord.mods;
            st->phase_ms   = now_ms;
            st->detect_x   = 0;
            st->detect_y   = 0;
            st->zoom_accum = 0.0f;
            if (chord.mods != 0) {
                st->phase      = ERGOKEEB_CAD_PHASE_MOD_SETTLE;
                out.press_mods = chord.mods;
            } else {
                st->phase        = ERGOKEEB_CAD_PHASE_BTN_PRIME;
                out.hold_buttons = chord.buttons;
            }
        } else {
            // Vertical dominant -> Zoom In/Out scroll wheel ticks
            int16_t seed_y = st->detect_y;
            st->active     = true;
            st->gesture    = ERGOKEEB_CAD_GESTURE_ZOOM;
            st->phase      = ERGOKEEB_CAD_PHASE_DRAG;
            st->buttons    = 0;
            st->mods       = 0;
            st->phase_ms   = now_ms;
            st->detect_x   = 0;
            st->detect_y   = 0;
            st->zoom_accum = 0.0f;
            out.zoom_v     = ergokeeb_cad_zoom_ticks(st, seed_y, zoom_divisor, zoom_invert);
        }
        return out;
    }

    if (st->gesture == ERGOKEEB_CAD_GESTURE_ZOOM) {
        out.zero_xy      = true;
        out.hold_buttons = 0;
        if (is_pan_mode || !allow_zoom) {
            ergokeeb_cad_state_clear(st);
            return out;
        }
        if (dy != 0) {
            st->last_ms = now_ms;
            out.zoom_v  = ergokeeb_cad_zoom_ticks(st, dy, zoom_divisor, zoom_invert);
        } else if ((uint16_t)(now_ms - st->last_ms) >= release_ms) {
            ergokeeb_cad_state_clear(st);
        }
        return out;
    }

    // Active ORBIT or PAN drag
    bool                 want_pan = (st->gesture == ERGOKEEB_CAD_GESTURE_PAN);
    ergokeeb_cad_chord_t chord    = ergokeeb_get_cad_chord(profile, is_pan_mode);
    if (want_pan != is_pan_mode || st->buttons != chord.buttons || st->mods != chord.mods) {
        out.release_mods = st->mods;
        st->active       = true;
        st->gesture      = is_pan_mode ? ERGOKEEB_CAD_GESTURE_PAN : ERGOKEEB_CAD_GESTURE_ORBIT;
        st->buttons      = chord.buttons;
        st->mods         = chord.mods;
        st->last_ms      = now_ms;
        st->phase_ms     = now_ms;
        st->zoom_accum   = 0.0f;
        if (chord.mods != 0) {
            st->phase      = ERGOKEEB_CAD_PHASE_MOD_SETTLE;
            out.press_mods = chord.mods;
        } else {
            st->phase        = ERGOKEEB_CAD_PHASE_BTN_PRIME;
            out.hold_buttons = chord.buttons;
        }
        out.zero_xy = true;
        return out;
    }

    if (has_motion) {
        st->last_ms = now_ms;
    }

    if (st->phase == ERGOKEEB_CAD_PHASE_MOD_SETTLE) {
        out.hold_buttons = 0;
        out.zero_xy      = true;
        if ((uint16_t)(now_ms - st->phase_ms) >= ERGOKEEB_CAD_MOD_SETTLE_MS) {
            st->phase        = ERGOKEEB_CAD_PHASE_BTN_PRIME;
            st->phase_ms     = now_ms;
            out.hold_buttons = st->buttons;
        }
        return out;
    }

    if (st->phase == ERGOKEEB_CAD_PHASE_BTN_PRIME) {
        out.hold_buttons = st->buttons;
        out.zero_xy      = true;
        if ((uint16_t)(now_ms - st->phase_ms) >= ERGOKEEB_CAD_BTN_PRIME_MS) {
            st->phase    = ERGOKEEB_CAD_PHASE_DRAG;
            st->phase_ms = now_ms;
        }
        return out;
    }

    // ERGOKEEB_CAD_PHASE_DRAG
    if (!has_motion && (uint16_t)(now_ms - st->last_ms) >= release_ms) {
        out.hold_buttons = 0;
        out.zero_xy      = true;
        if (st->mods != 0) {
            st->phase    = ERGOKEEB_CAD_PHASE_REL_WAIT;
            st->phase_ms = now_ms;
        } else {
            ergokeeb_cad_state_clear(st);
        }
        return out;
    }

    out.hold_buttons = st->buttons;
    out.zero_xy      = false;
    return out;
}

typedef enum {
    ERGOKEEB_CAD_DUAL_NONE      = 0,
    ERGOKEEB_CAD_DUAL_RUN_LEFT  = 1, // Run CAD on left, zero right XY
    ERGOKEEB_CAD_DUAL_RUN_RIGHT = 2, // Run CAD on right, zero left XY
    ERGOKEEB_CAD_DUAL_HANDOFF_L = 3, // Interrupt active right CAD, switch active_side to left, zero left XY this tick
    ERGOKEEB_CAD_DUAL_HANDOFF_R = 4, // Interrupt active left CAD, switch active_side to right, zero right XY this tick
} ergokeeb_cad_dual_action_t;

static inline ergokeeb_cad_dual_action_t ergokeeb_cad_dual_arbitrate(
    uint8_t *active_side,
    bool     drag_active,
    int16_t  lx,
    int16_t  ly,
    int16_t  rx,
    int16_t  ry
) {
    int32_t l_mag = (lx < 0 ? -(int32_t)lx : (int32_t)lx) + (ly < 0 ? -(int32_t)ly : (int32_t)ly);
    int32_t r_mag = (rx < 0 ? -(int32_t)rx : (int32_t)rx) + (ry < 0 ? -(int32_t)ry : (int32_t)ry);
    if (!drag_active) {
        if (r_mag > 0 && l_mag == 0) {
            *active_side = 1;
        } else if (l_mag > 0 && r_mag == 0) {
            *active_side = 0;
        } else if (l_mag > 0 && r_mag > 0) {
            *active_side = (r_mag > l_mag) ? 1 : 0;
        }
        return (*active_side == 1) ? ERGOKEEB_CAD_DUAL_RUN_RIGHT : ERGOKEEB_CAD_DUAL_RUN_LEFT;
    }
    if (*active_side == 0 && l_mag == 0 && r_mag >= 2) {
        *active_side = 1;
        return ERGOKEEB_CAD_DUAL_HANDOFF_R;
    }
    if (*active_side == 1 && r_mag == 0 && l_mag >= 2) {
        *active_side = 0;
        return ERGOKEEB_CAD_DUAL_HANDOFF_L;
    }
    return (*active_side == 1) ? ERGOKEEB_CAD_DUAL_RUN_RIGHT : ERGOKEEB_CAD_DUAL_RUN_LEFT;
}

typedef struct {
    float   divisor_h;
    float   divisor_v;
    bool    invert_h;
    bool    invert_v;
    bool    horizontal_enable;
    bool    axis_lock;
    bool    layer_overrides_enable;
    uint8_t layer_modes[ERGOKEEB_MAX_LAYERS]; // ERGOKEEB_TB_MODE_INHERIT or CURSOR/SCROLL/BOTH/DISABLED
} ergokeeb_side_scroll_config_t;

typedef struct {
    float              accum_x;
    float              accum_y;
    ergokeeb_tb_mode_t base_mode;           // Default / runtime-toggled mode for this side
    ergokeeb_tb_mode_t last_effective_mode; // Tracks transitions to clear stale accumulators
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
    int8_t  arrow_x; // -4..+4 arrow taps (<0 Left, >0 Right)
    int8_t  arrow_y; // -4..+4 arrow taps (<0 Up, >0 Down)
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
    side->base_mode = (side->base_mode == ERGOKEEB_TB_MODE_SCROLL) ? ERGOKEEB_TB_MODE_CURSOR : ERGOKEEB_TB_MODE_SCROLL;
    ergokeeb_side_reset_accum(side);
}

static inline uint16_t ergokeeb_cpi_adjust(ergokeeb_dual_trackball_state_t *state, int16_t delta) {
    int32_t next     = (int32_t)state->right_cpi + (int32_t)delta;
    state->right_cpi = ergokeeb_clamp_cpi(next);
    return state->snipe_active ? state->snipe_cpi : state->right_cpi;
}

/**
 * Resolve the effective active layer for trackball mode overrides.
 * When Auto-Mouse temporarily activates am_layer (e.g. L4 _MOUSE) while the user
 * is also on a lower layer (e.g. L1 _NAV), ignore am_layer so it cannot shadow
 * the user's explicit per-layer scroll/cursor override.
 */
static inline uint8_t ergokeeb_resolve_active_layer(uint32_t layer_mask, uint32_t default_mask, uint8_t am_layer, bool am_auto_active) {
    uint32_t am_bit      = (am_layer < ERGOKEEB_MAX_LAYERS) ? (1UL << am_layer) : 0UL;
    uint32_t user_layers = layer_mask & ~am_bit;
    uint32_t eff_mask    = (am_auto_active && user_layers != 0) ? (user_layers | default_mask) : (layer_mask | default_mask);
    for (int8_t l = ERGOKEEB_MAX_LAYERS - 1; l >= 0; l--) {
        if (eff_mask & (1UL << l)) {
            return (uint8_t)l;
        }
    }
    return 0;
}

/**
 * Determine the effective operating mode (CURSOR, SCROLL, BOTH, or DISABLED)
 * for a trackball side on the given active layer.
 */
static inline ergokeeb_tb_mode_t ergokeeb_get_effective_mode(const ergokeeb_side_scroll_state_t *side, const ergokeeb_side_scroll_config_t *cfg, uint8_t active_layer) {
    ergokeeb_tb_mode_t mode = side->base_mode;
    if (cfg->layer_overrides_enable && active_layer < ERGOKEEB_MAX_LAYERS) {
        uint8_t ov = cfg->layer_modes[active_layer];
        if (ov != ERGOKEEB_TB_MODE_INHERIT && ov <= ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY) {
            mode = (ergokeeb_tb_mode_t)ov;
        }
    }
    return mode;
}

/**
 * Process a single trackball side (Left OR Right) according to its effective mode:
 *   - CURSOR:   passes (x, y) through untouched
 *   - SCROLL:   converts (x, y) into smoothed (h, v) ticks and zeros (x, y)
 *   - BOTH:     converts (x, y) into smoothed (h, v) ticks AND keeps (x, y)
 *   - DISABLED: zeros (x, y) and emits no scroll (preserves mouse buttons)
 */
static inline void ergokeeb_process_trackball_side(ergokeeb_side_scroll_state_t *side, const ergokeeb_side_scroll_config_t *cfg, ergokeeb_trackball_deltas_t *deltas, uint8_t active_layer) {
    ergokeeb_tb_mode_t mode = ergokeeb_get_effective_mode(side, cfg, active_layer);
    deltas->arrow_x         = 0;
    deltas->arrow_y         = 0;

    // Clear residual fractional scroll/arrow ticks on any mode transition
    if (mode != side->last_effective_mode) {
        ergokeeb_side_reset_accum(side);
        side->last_effective_mode = mode;
    }

    if (mode == ERGOKEEB_TB_MODE_DISABLED) {
        deltas->x = 0;
        deltas->y = 0;
        return;
    }

    if (mode == ERGOKEEB_TB_MODE_CURSOR || ergokeeb_mode_is_cad(mode)) {
        return;
    }

    if (mode == ERGOKEEB_TB_MODE_ARROWS) {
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

        side->accum_x += (float)dx / div_h;
        side->accum_y += (float)dy / div_v;

        int32_t ax_steps = (int32_t)side->accum_x;
        int32_t ay_steps = (int32_t)side->accum_y;
        side->accum_x -= (float)ax_steps;
        side->accum_y -= (float)ay_steps;

        deltas->arrow_x = (int8_t)ergokeeb_clamp_i16(ax_steps, -4, 4);
        deltas->arrow_y = (int8_t)ergokeeb_clamp_i16(ay_steps, -4, 4);
        deltas->x       = 0;
        deltas->y       = 0;
        return;
    }

    // SCROLL or BOTH: compute smoothed scroll ticks from (dx, dy)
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

    // Zero cursor movement only in SCROLL-only mode; keep cursor intact in BOTH mode
    if (mode == ERGOKEEB_TB_MODE_SCROLL) {
        deltas->x = 0;
        deltas->y = 0;
    }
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
    out.arrow_x = (int8_t)ergokeeb_clamp_i16((int32_t)left.arrow_x + (int32_t)right.arrow_x, -4, 4);
    out.arrow_y = (int8_t)ergokeeb_clamp_i16((int32_t)left.arrow_y + (int32_t)right.arrow_y, -4, 4);
    out.buttons = left.buttons | right.buttons;
    return out;
}

// Runtime sensor orientation byte:
//   bits 0..1: rotation quarter-turns (0=0°, 1=90°, 2=180°, 3=270°)
//   bit 2:     invert X
//   bit 3:     invert Y
//   bit 7:     valid sentinel
#define ERGOKEEB_ORIENT_ROT_MASK 0x03U
#define ERGOKEEB_ORIENT_INV_X    (1U << 2)
#define ERGOKEEB_ORIENT_INV_Y    (1U << 3)
#define ERGOKEEB_ORIENT_VALID    (1U << 7)
#define ERGOKEEB_ORIENT_MASK     (ERGOKEEB_ORIENT_ROT_MASK | ERGOKEEB_ORIENT_INV_X | ERGOKEEB_ORIENT_INV_Y | ERGOKEEB_ORIENT_VALID)

static inline uint8_t ergokeeb_pack_orient(uint8_t rot_quarter, bool inv_x, bool inv_y) {
    return (uint8_t)((rot_quarter & ERGOKEEB_ORIENT_ROT_MASK) | (inv_x ? ERGOKEEB_ORIENT_INV_X : 0) | (inv_y ? ERGOKEEB_ORIENT_INV_Y : 0) | ERGOKEEB_ORIENT_VALID);
}

/**
 * Transform (x, y) from QMK's compile-time baked orientation to the user's live target orientation.
 * Mirrors QMK pointing_device_adjust_by_defines(): rotate first (90=(y,-x), 180=(-x,-y), 270=(-y,x)), then invert X/Y.
 * When target == baked (ignoring VALID bit), this is a zero-cost no-op.
 */
static inline void ergokeeb_apply_sensor_orient(int16_t *x, int16_t *y, uint8_t baked_orient, uint8_t target_orient) {
    uint8_t b = (uint8_t)(baked_orient & 0x0FU);
    uint8_t t = (uint8_t)(target_orient & 0x0FU);
    if (b == t) {
        return;
    }
    int16_t vx = *x;
    int16_t vy = *y;

    // 1. Undo QMK's baked transform in reverse order: undo invert X/Y, then undo rotation
    if (b & ERGOKEEB_ORIENT_INV_X) vx = (int16_t)-vx;
    if (b & ERGOKEEB_ORIENT_INV_Y) vy = (int16_t)-vy;
    uint8_t inv_rot = (uint8_t)((4U - (b & ERGOKEEB_ORIENT_ROT_MASK)) & 3U);
    if (inv_rot == 1U) {
        int16_t tmp = vx; vx = vy; vy = (int16_t)-tmp;
    } else if (inv_rot == 2U) {
        vx = (int16_t)-vx; vy = (int16_t)-vy;
    } else if (inv_rot == 3U) {
        int16_t tmp = vx; vx = (int16_t)-vy; vy = tmp;
    }

    // 2. Apply live target transform in QMK order: rotate first, then invert X/Y
    uint8_t trot = (uint8_t)(t & ERGOKEEB_ORIENT_ROT_MASK);
    if (trot == 1U) {
        int16_t tmp = vx; vx = vy; vy = (int16_t)-tmp;
    } else if (trot == 2U) {
        vx = (int16_t)-vx; vy = (int16_t)-vy;
    } else if (trot == 3U) {
        int16_t tmp = vx; vx = (int16_t)-vy; vy = tmp;
    }
    if (t & ERGOKEEB_ORIENT_INV_X) vx = (int16_t)-vx;
    if (t & ERGOKEEB_ORIENT_INV_Y) vy = (int16_t)-vy;

    *x = ergokeeb_clamp_i16(vx, -127, 127);
    *y = ergokeeb_clamp_i16(vy, -127, 127);
}
#endif // ERGOKEEB_TRACKBALL_SCROLL_H
