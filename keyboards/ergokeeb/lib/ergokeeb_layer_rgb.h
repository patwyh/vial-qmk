// Copyright 2026 ErgoKeeb
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shared ErgoKeeb Per-Layer RGB Helper (RGB Matrix + RGBLight + no-op fallback)

#pragma once

#include <stdbool.h>
#include <stdint.h>
#include <string.h>

#include "ergokeeb_webhid.h"

#ifndef ERGOKEEB_LAYER_RGB_ENABLE
#    define ERGOKEEB_LAYER_RGB_ENABLE 0
#endif

#ifndef ERGOKEEB_LAYER_RGB_TINT_ONLY
#    define ERGOKEEB_LAYER_RGB_TINT_ONLY 0
#endif

#ifndef ERGOKEEB_LAYER_RGB_USE_GLOBAL_VAL
#    define ERGOKEEB_LAYER_RGB_USE_GLOBAL_VAL 1
#endif

#ifndef ERGOKEEB_LAYER_RGB_ACTIVE_MASK
// Default: layers 1..5 active; layer 0 keeps the user's VialRGB animation
#    define ERGOKEEB_LAYER_RGB_ACTIVE_MASK 0x3E
#endif

#ifndef ERGOKEEB_LAYER_RGB_HSV_INIT
#    define ERGOKEEB_LAYER_RGB_HSV_INIT { \
        { 128, 255, 180 }, /* L0: Cyan    */ \
        { 128, 255, 180 }, /* L1: Cyan    */ \
        {  28, 255, 180 }, /* L2: Amber   */ \
        { 192, 255, 180 }, /* L3: Violet  */ \
        {  85, 255, 180 }, /* L4: Emerald */ \
        { 240, 255, 180 }, /* L5: Rose    */ \
        { 160, 255, 180 }, /* L6: Blue    */ \
        {   0,   0, 180 }, /* L7: White   */ \
    }
#endif

typedef struct {
    bool    override_active;
    uint8_t saved_mode;
    uint8_t saved_h;
    uint8_t saved_s;
    uint8_t saved_v;
} ergokeeb_layer_rgb_runtime_state_t;

static inline void ergokeeb_layer_rgb_populate_defaults(ergokeeb_layer_rgb_eeprom_t *cfg) {
    static const uint8_t default_hsv[ERGOKEEB_LAYER_RGB_MAX_LAYERS][3] = ERGOKEEB_LAYER_RGB_HSV_INIT;
    memset(cfg, 0, sizeof(*cfg));
    cfg->magic       = ERGOKEEB_LAYER_RGB_MAGIC;
    cfg->flags       = (uint8_t)(
        ERGOKEEB_LRGB_VALID |
        ((ERGOKEEB_LAYER_RGB_ENABLE != 0) ? ERGOKEEB_LRGB_ENABLED : 0) |
        ((ERGOKEEB_LAYER_RGB_TINT_ONLY != 0) ? ERGOKEEB_LRGB_TINT_ONLY : 0) |
        ((ERGOKEEB_LAYER_RGB_USE_GLOBAL_VAL != 0) ? ERGOKEEB_LRGB_USE_GLOBAL_VAL : 0)
    );
    cfg->active_mask = (uint8_t)(ERGOKEEB_LAYER_RGB_ACTIVE_MASK);
    memcpy(cfg->hsv, default_hsv, sizeof(cfg->hsv));
}

static inline void ergokeeb_layer_rgb_apply_for_layer(
    ergokeeb_layer_rgb_runtime_state_t *st,
    const ergokeeb_layer_rgb_eeprom_t  *cfg,
    uint8_t                             layer
) {
#ifdef RGB_MATRIX_ENABLE
    if (!st || !cfg) return;
    if (!rgb_matrix_is_enabled()) return;

    bool want = ((cfg->flags & ERGOKEEB_LRGB_ENABLED) != 0) &&
                (layer < ERGOKEEB_LAYER_RGB_MAX_LAYERS) &&
                ((cfg->active_mask & (1U << layer)) != 0);

    if (want) {
        if (!st->override_active) {
            st->saved_mode      = rgb_matrix_get_mode();
            HSV cur             = rgb_matrix_get_hsv();
            st->saved_h         = cur.h;
            st->saved_s         = cur.s;
            st->saved_v         = cur.v;
            st->override_active = true;
        }
        uint8_t h = cfg->hsv[layer][0];
        uint8_t s = cfg->hsv[layer][1];
        uint8_t v = (cfg->flags & ERGOKEEB_LRGB_USE_GLOBAL_VAL) ? st->saved_v : cfg->hsv[layer][2];
#    ifdef RGB_MATRIX_MAXIMUM_BRIGHTNESS
        if (v > RGB_MATRIX_MAXIMUM_BRIGHTNESS) {
            v = RGB_MATRIX_MAXIMUM_BRIGHTNESS;
        }
#    endif
        if ((cfg->flags & ERGOKEEB_LRGB_TINT_ONLY) == 0) {
            rgb_matrix_mode_noeeprom(RGB_MATRIX_SOLID_COLOR);
        } else {
            rgb_matrix_mode_noeeprom(st->saved_mode);
        }
        rgb_matrix_sethsv_noeeprom(h, s, v);
    } else if (st->override_active) {
        rgb_matrix_mode_noeeprom(st->saved_mode);
        rgb_matrix_sethsv_noeeprom(st->saved_h, st->saved_s, st->saved_v);
        st->override_active = false;
    }
#elif defined(RGBLIGHT_ENABLE)
    if (!st || !cfg) return;
    if (!rgblight_is_enabled()) return;

    bool want = ((cfg->flags & ERGOKEEB_LRGB_ENABLED) != 0) &&
                (layer < ERGOKEEB_LAYER_RGB_MAX_LAYERS) &&
                ((cfg->active_mask & (1U << layer)) != 0);

    if (want) {
        if (!st->override_active) {
            st->saved_mode      = rgblight_get_mode();
            st->saved_h         = rgblight_get_hue();
            st->saved_s         = rgblight_get_sat();
            st->saved_v         = rgblight_get_val();
            st->override_active = true;
        }
        uint8_t h = cfg->hsv[layer][0];
        uint8_t s = cfg->hsv[layer][1];
        uint8_t v = (cfg->flags & ERGOKEEB_LRGB_USE_GLOBAL_VAL) ? st->saved_v : cfg->hsv[layer][2];
#    ifdef RGBLIGHT_LIMIT_VAL
        if (v > RGBLIGHT_LIMIT_VAL) {
            v = RGBLIGHT_LIMIT_VAL;
        }
#    endif
        if ((cfg->flags & ERGOKEEB_LRGB_TINT_ONLY) == 0) {
            rgblight_mode_noeeprom(RGBLIGHT_MODE_STATIC_LIGHT);
        } else {
            rgblight_mode_noeeprom(st->saved_mode);
        }
        rgblight_sethsv_noeeprom(h, s, v);
    } else if (st->override_active) {
        rgblight_mode_noeeprom(st->saved_mode);
        rgblight_sethsv_noeeprom(st->saved_h, st->saved_s, st->saved_v);
        st->override_active = false;
    }
#else
    (void)st;
    (void)cfg;
    (void)layer;
#endif
}
