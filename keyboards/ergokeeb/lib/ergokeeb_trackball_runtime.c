// Copyright 2026 ErgoKeeb
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shared ErgoKeeb Trackball Live WebHID (0xE0) + 64-byte EEPROM + 4-Mode Per-Layer Engine
// Drop-in runtime for Dual, Right-Only, and Left-Only ErgoKeeb trackball keyboards.

#ifdef POINTING_DEVICE_ENABLE

#include "quantum.h"
#include "eeconfig.h"
#include "pointing_device.h"

#ifdef VIA_ENABLE
#    include "via.h"
#endif

#include <stdlib.h>
#include <string.h>

#include "trackball_scroll.h"
#include "ergokeeb_webhid.h"
#include "ergokeeb_layer_rgb.h"
#include "ergokeeb_trackball_runtime.h"

#if defined(POINTING_DEVICE_DRIVER_cirque_pinnacle_spi) || defined(POINTING_DEVICE_DRIVER_cirque_pinnacle_i2c)
#    include "../../../drivers/sensors/cirque_pinnacle_gestures.h"
#    define ERGOKEEB_IS_CIRQUE_TRACKPAD 1
#    define ERGOKEEB_RT_TP_CAP ERGOKEEB_CAP_TRACKPAD
#else
#    define ERGOKEEB_RT_TP_CAP 0U
#endif

#ifndef ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT
#    define ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT 0
#endif

/* Fallback defaults (can be overridden per keyboard in config.h) */
#ifndef ERGOKEEB_MODEL_NAME
#    define ERGOKEEB_MODEL_NAME "ErgoKeeb TB"
#endif
#ifndef ERGOKEEB_LEFT_DEFAULT_MODE
#    define ERGOKEEB_LEFT_DEFAULT_MODE ERGOKEEB_TB_MODE_SCROLL
#endif
#ifndef ERGOKEEB_LEFT_LAYER_OVERRIDES_ENABLE
#    define ERGOKEEB_LEFT_LAYER_OVERRIDES_ENABLE 0
#endif
#ifndef ERGOKEEB_LEFT_LAYER_MODES
#    define ERGOKEEB_LEFT_LAYER_MODES { \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT  \
    }
#endif

#ifndef ERGOKEEB_RIGHT_DEFAULT_MODE
#    define ERGOKEEB_RIGHT_DEFAULT_MODE ERGOKEEB_TB_MODE_CURSOR
#endif
#ifndef ERGOKEEB_RIGHT_LAYER_OVERRIDES_ENABLE
#    define ERGOKEEB_RIGHT_LAYER_OVERRIDES_ENABLE 0
#endif
#ifndef ERGOKEEB_RIGHT_LAYER_MODES
#    define ERGOKEEB_RIGHT_LAYER_MODES { \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, \
        ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT, ERGOKEEB_TB_MODE_INHERIT  \
    }
#endif

#ifndef ERGOKEEB_LEFT_CPI
#    ifdef PMW3389_CPI
#        define ERGOKEEB_LEFT_CPI PMW3389_CPI
#    else
#        define ERGOKEEB_LEFT_CPI 800
#    endif
#endif
#ifndef ERGOKEEB_RIGHT_CPI
#    ifdef PMW3389_CPI
#        define ERGOKEEB_RIGHT_CPI PMW3389_CPI
#    else
#        define ERGOKEEB_RIGHT_CPI 1000
#    endif
#endif
#ifndef ERGOKEEB_SNIPE_CPI
#    define ERGOKEEB_SNIPE_CPI 400
#endif
#ifndef ERGOKEEB_CPI_STEP
#    define ERGOKEEB_CPI_STEP 200
#endif
#ifndef ERGOKEEB_SCROLL_DIVISOR_V
#    define ERGOKEEB_SCROLL_DIVISOR_V 24.0f
#endif
#ifndef ERGOKEEB_SCROLL_DIVISOR_H
#    define ERGOKEEB_SCROLL_DIVISOR_H 24.0f
#endif
#ifndef ERGOKEEB_SCROLL_INVERT_V
#    define ERGOKEEB_SCROLL_INVERT_V 1
#endif
#ifndef ERGOKEEB_SCROLL_INVERT_H
#    define ERGOKEEB_SCROLL_INVERT_H 0
#endif
#ifndef ERGOKEEB_SCROLL_HORIZONTAL_ENABLE
#    define ERGOKEEB_SCROLL_HORIZONTAL_ENABLE 1
#endif
#ifndef ERGOKEEB_SCROLL_AXIS_LOCK
#    define ERGOKEEB_SCROLL_AXIS_LOCK 0
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_DIVISOR_V
#    define ERGOKEEB_RIGHT_SCROLL_DIVISOR_V ERGOKEEB_SCROLL_DIVISOR_V
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_DIVISOR_H
#    define ERGOKEEB_RIGHT_SCROLL_DIVISOR_H ERGOKEEB_SCROLL_DIVISOR_H
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_INVERT_V
#    define ERGOKEEB_RIGHT_SCROLL_INVERT_V ERGOKEEB_SCROLL_INVERT_V
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_INVERT_H
#    define ERGOKEEB_RIGHT_SCROLL_INVERT_H ERGOKEEB_SCROLL_INVERT_H
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE
#    define ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE ERGOKEEB_SCROLL_HORIZONTAL_ENABLE
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK
#    define ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK ERGOKEEB_SCROLL_AXIS_LOCK
#endif
#ifndef ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE
#    define ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE 0
#endif
#ifndef AUTO_MOUSE_DEFAULT_LAYER
#    define AUTO_MOUSE_DEFAULT_LAYER 4
#endif
#ifndef AUTO_MOUSE_TIME
#    define AUTO_MOUSE_TIME 650
#endif
#ifndef AUTO_MOUSE_THRESHOLD
#    define AUTO_MOUSE_THRESHOLD 10
#endif
#ifndef ERGOKEEB_AM_TOGGLE_COMBO_ENABLE
#    define ERGOKEEB_AM_TOGGLE_COMBO_ENABLE 0
#endif
#ifndef ERGOKEEB_AM_TOGGLE_KEY1_ROW
#    define ERGOKEEB_AM_TOGGLE_KEY1_ROW 4
#endif
#ifndef ERGOKEEB_AM_TOGGLE_KEY1_COL
#    define ERGOKEEB_AM_TOGGLE_KEY1_COL 6
#endif
#ifndef ERGOKEEB_AM_TOGGLE_KEY2_ROW
#    define ERGOKEEB_AM_TOGGLE_KEY2_ROW 4
#endif
#ifndef ERGOKEEB_AM_TOGGLE_KEY2_COL
#    define ERGOKEEB_AM_TOGGLE_KEY2_COL 4
#endif
#ifndef ERGOKEEB_LEFT_LAYER_CPI_ENABLE
#    define ERGOKEEB_LEFT_LAYER_CPI_ENABLE 0
#endif
#ifndef ERGOKEEB_RIGHT_LAYER_CPI_ENABLE
#    define ERGOKEEB_RIGHT_LAYER_CPI_ENABLE 0
#endif
#ifndef ERGOKEEB_LEFT_LAYER_CPIS
#    define ERGOKEEB_LEFT_LAYER_CPIS { 0, 0, 0, 0, 0, 0, 0, 0 }
#endif
#ifndef ERGOKEEB_RIGHT_LAYER_CPIS
#    define ERGOKEEB_RIGHT_LAYER_CPIS { 0, 0, 0, 0, 0, 0, 0, 0 }
#endif
#ifndef ERGOKEEB_CAD_PROFILE
#    define ERGOKEEB_CAD_PROFILE 0
#endif
#ifndef ERGOKEEB_CAD_RELEASE_MS
#    define ERGOKEEB_CAD_RELEASE_MS 140
#endif
#ifndef ERGOKEEB_CAD_FLAGS
#    define ERGOKEEB_CAD_FLAGS 0
#endif

#ifdef DYNAMIC_KEYMAP_LAYER_COUNT
#    define ERGOKEEB_RT_LAYER_COUNT DYNAMIC_KEYMAP_LAYER_COUNT
#else
#    define ERGOKEEB_RT_LAYER_COUNT 4
#endif

#if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
#    define ERGOKEEB_RT_SIDE_CAPS (ERGOKEEB_CAP_DUAL_TRACKBALL | ERGOKEEB_CAP_LEFT_TRACKBALL | ERGOKEEB_CAP_RIGHT_TRACKBALL)
#elif defined(POINTING_DEVICE_LEFT)
#    define ERGOKEEB_RT_SIDE_CAPS (ERGOKEEB_CAP_LEFT_TRACKBALL)
#else
#    define ERGOKEEB_RT_SIDE_CAPS (ERGOKEEB_CAP_RIGHT_TRACKBALL)
#endif

#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
#    define ERGOKEEB_RT_AM_CAP ERGOKEEB_CAP_AUTO_MOUSE
#else
#    define ERGOKEEB_RT_AM_CAP 0U
#endif

#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 64
#    define ERGOKEEB_RT_EE_CAP ERGOKEEB_CAP_EEPROM_PERSIST
#else
#    define ERGOKEEB_RT_EE_CAP 0U
#endif

static ergokeeb_side_scroll_config_t g_left_scroll_config = {
    .divisor_h              = (float)ERGOKEEB_SCROLL_DIVISOR_H,
    .divisor_v              = (float)ERGOKEEB_SCROLL_DIVISOR_V,
    .invert_h               = (ERGOKEEB_SCROLL_INVERT_H != 0),
    .invert_v               = (ERGOKEEB_SCROLL_INVERT_V != 0),
    .horizontal_enable      = (ERGOKEEB_SCROLL_HORIZONTAL_ENABLE != 0),
    .axis_lock              = (ERGOKEEB_SCROLL_AXIS_LOCK != 0),
    .layer_overrides_enable = (ERGOKEEB_LEFT_LAYER_OVERRIDES_ENABLE != 0),
    .layer_modes            = ERGOKEEB_LEFT_LAYER_MODES,
};

static ergokeeb_side_scroll_config_t g_right_scroll_config = {
    .divisor_h              = (float)ERGOKEEB_RIGHT_SCROLL_DIVISOR_H,
    .divisor_v              = (float)ERGOKEEB_RIGHT_SCROLL_DIVISOR_V,
    .invert_h               = (ERGOKEEB_RIGHT_SCROLL_INVERT_H != 0),
    .invert_v               = (ERGOKEEB_RIGHT_SCROLL_INVERT_V != 0),
    .horizontal_enable      = (ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE != 0),
    .axis_lock              = (ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK != 0),
    .layer_overrides_enable = (ERGOKEEB_RIGHT_LAYER_OVERRIDES_ENABLE != 0),
    .layer_modes            = ERGOKEEB_RIGHT_LAYER_MODES,
};

static ergokeeb_dual_trackball_state_t g_scroll_state = {
    .left = {
        .accum_x             = 0.0f,
        .accum_y             = 0.0f,
        .base_mode           = (ergokeeb_tb_mode_t)(ERGOKEEB_LEFT_DEFAULT_MODE),
        .last_effective_mode = (ergokeeb_tb_mode_t)(ERGOKEEB_LEFT_DEFAULT_MODE),
    },
    .right = {
        .accum_x             = 0.0f,
        .accum_y             = 0.0f,
        .base_mode           = (ergokeeb_tb_mode_t)(ERGOKEEB_RIGHT_DEFAULT_MODE),
        .last_effective_mode = (ergokeeb_tb_mode_t)(ERGOKEEB_RIGHT_DEFAULT_MODE),
    },
    .snipe_active = false,
    .left_cpi     = ERGOKEEB_LEFT_CPI,
    .right_cpi    = ERGOKEEB_RIGHT_CPI,
    .snipe_cpi    = ERGOKEEB_SNIPE_CPI,
    .cpi_step     = ERGOKEEB_CPI_STEP,
};

static bool                      g_am_enabled              = true;
static uint8_t                   g_am_layer                = AUTO_MOUSE_DEFAULT_LAYER;
static uint16_t                  g_am_timeout_ms           = AUTO_MOUSE_TIME;
static uint8_t                   g_am_threshold            = AUTO_MOUSE_THRESHOLD;
static bool                      g_scroll_triggers_am      = (ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE != 0);
static bool                      g_am_toggle_combo_enabled = (ERGOKEEB_AM_TOGGLE_COMBO_ENABLE != 0);
static uint8_t                   g_am_toggle_key1          = ERGOKEEB_PACK_KEYPOS(ERGOKEEB_AM_TOGGLE_KEY1_ROW, ERGOKEEB_AM_TOGGLE_KEY1_COL);
static uint8_t                   g_am_toggle_key2          = ERGOKEEB_PACK_KEYPOS(ERGOKEEB_AM_TOGGLE_KEY2_ROW, ERGOKEEB_AM_TOGGLE_KEY2_COL);
static ergokeeb_am_combo_state_t g_am_combo_state          = {0};
#ifdef ERGOKEEB_IS_CIRQUE_TRACKPAD
static uint8_t                   g_trackpad_flags          = (uint8_t)(
    ERGOKEEB_TPFLAG_VALID
#    ifdef CIRQUE_PINNACLE_TAP_ENABLE
    | ERGOKEEB_TPFLAG_TAP_ENABLE
#    endif
#    ifdef POINTING_DEVICE_GESTURES_SCROLL_ENABLE
    | ERGOKEEB_TPFLAG_CIRCULAR_SCROLL
#    endif
#    if ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT != 0
    | ERGOKEEB_TPFLAG_CURSOR_GLIDE
#    endif
);
#else
static uint8_t                   g_trackpad_flags          = 0;
#endif
static ergokeeb_layer_rgb_eeprom_t        g_layer_rgb;
static ergokeeb_layer_rgb_runtime_state_t g_layer_rgb_rt = {0};
static ergokeeb_layer_cpi_eeprom_t        g_layer_cpi;
static ergokeeb_cad_config_eeprom_t       g_cad_cfg;
static ergokeeb_cad_drag_state_t          g_cad_drag = {0};
static uint8_t                            g_cad_injected_buttons_l = 0;
static uint8_t                            g_cad_injected_buttons_r = 0;
#if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
static uint8_t                            g_cad_active_side = 0;
#endif

static void ergokeeb_populate_cad_defaults(ergokeeb_cad_config_eeprom_t *cad) {
    memset(cad, 0, sizeof(*cad));
    cad->magic      = ERGOKEEB_CAD_MAGIC;
    cad->profile    = ergokeeb_clamp_u8((uint8_t)ERGOKEEB_CAD_PROFILE, 0, ERGOKEEB_CAD_PROFILE_MAX);
    cad->flags      = (uint8_t)(((uint8_t)ERGOKEEB_CAD_FLAGS & ERGOKEEB_CADFLAG_MASK) | ERGOKEEB_CADFLAG_VALID);
    cad->release_ms = ergokeeb_clamp_u16((uint16_t)ERGOKEEB_CAD_RELEASE_MS, 40, 1000);
}

static void ergokeeb_cad_apply_mod_diff(uint8_t press_mods, uint8_t release_mods) {
    bool changed = false;
    if (release_mods & ERGOKEEB_CAD_MOD_SHIFT) { unregister_code(KC_LSFT); changed = true; }
    if (release_mods & ERGOKEEB_CAD_MOD_CTRL)  { unregister_code(KC_LCTL); changed = true; }
    if (release_mods & ERGOKEEB_CAD_MOD_ALT)   { unregister_code(KC_LALT); changed = true; }
    if (press_mods & ERGOKEEB_CAD_MOD_SHIFT)   { register_code(KC_LSFT); changed = true; }
    if (press_mods & ERGOKEEB_CAD_MOD_CTRL)    { register_code(KC_LCTL); changed = true; }
    if (press_mods & ERGOKEEB_CAD_MOD_ALT)     { register_code(KC_LALT); changed = true; }
    if (changed) {
        send_keyboard_report();
    }
}
#if (defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)) || defined(POINTING_DEVICE_LEFT)
static uint16_t                           g_applied_left_cpi  = 0;
#endif
#if (defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)) || !defined(POINTING_DEVICE_LEFT)
static uint16_t                           g_applied_right_cpi = 0;
#endif

static void ergokeeb_populate_layer_cpi_defaults(ergokeeb_layer_cpi_eeprom_t *lcpi) {
    static const uint16_t def_left[ERGOKEEB_LAYER_CPI_MAX_LAYERS]  = ERGOKEEB_LEFT_LAYER_CPIS;
    static const uint16_t def_right[ERGOKEEB_LAYER_CPI_MAX_LAYERS] = ERGOKEEB_RIGHT_LAYER_CPIS;
    memset(lcpi, 0, sizeof(*lcpi));
    lcpi->magic = ERGOKEEB_LAYER_CPI_MAGIC;
    lcpi->flags = (uint8_t)(
        ERGOKEEB_LCPI_VALID |
        ((ERGOKEEB_LEFT_LAYER_CPI_ENABLE != 0) ? ERGOKEEB_LCPI_LEFT_ENABLE : 0) |
        ((ERGOKEEB_RIGHT_LAYER_CPI_ENABLE != 0) ? ERGOKEEB_LCPI_RIGHT_ENABLE : 0)
    );
    for (uint8_t i = 0; i < ERGOKEEB_LAYER_CPI_MAX_LAYERS; i++) {
        lcpi->left_cpi_div50[i]  = def_left[i]  > 0 ? (uint8_t)ergokeeb_clamp_u16(ergokeeb_clamp_cpi(def_left[i]) / 50, 2, 255) : 0;
        lcpi->right_cpi_div50[i] = def_right[i] > 0 ? (uint8_t)ergokeeb_clamp_u16(ergokeeb_clamp_cpi(def_right[i]) / 50, 2, 255) : 0;
    }
}

static void ergokeeb_sync_active_cpi(uint8_t active_layer, bool force) {
#if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
    uint16_t target_l = ergokeeb_resolve_layer_cpi(&g_layer_cpi, true, active_layer, g_scroll_state.left_cpi);
    uint16_t target_r = g_scroll_state.snipe_active
                            ? g_scroll_state.snipe_cpi
                            : ergokeeb_resolve_layer_cpi(&g_layer_cpi, false, active_layer, g_scroll_state.right_cpi);
    if (force || target_l != g_applied_left_cpi) {
        pointing_device_set_cpi_on_side(true, target_l);
        g_applied_left_cpi = target_l;
    }
    if (force || target_r != g_applied_right_cpi) {
        pointing_device_set_cpi_on_side(false, target_r);
        g_applied_right_cpi = target_r;
    }
#elif defined(POINTING_DEVICE_LEFT)
    uint16_t target_s = g_scroll_state.snipe_active
                            ? g_scroll_state.snipe_cpi
                            : ergokeeb_resolve_layer_cpi(&g_layer_cpi, true, active_layer, g_scroll_state.left_cpi);
    if (force || target_s != g_applied_left_cpi) {
        pointing_device_set_cpi(target_s);
        g_applied_left_cpi = target_s;
    }
#else
    uint16_t target_r = g_scroll_state.snipe_active
                            ? g_scroll_state.snipe_cpi
                            : ergokeeb_resolve_layer_cpi(&g_layer_cpi, false, active_layer, g_scroll_state.right_cpi);
    if (force || target_r != g_applied_right_cpi) {
        pointing_device_set_cpi(target_r);
        g_applied_right_cpi = target_r;
    }
#endif
}

static void ergokeeb_emit_arrow_taps(int8_t ax, int8_t ay) {
    while (ax > 0) {
        tap_code(KC_RGHT);
        ax--;
    }
    while (ax < 0) {
        tap_code(KC_LEFT);
        ax++;
    }
    while (ay > 0) {
        tap_code(KC_DOWN);
        ay--;
    }
    while (ay < 0) {
        tap_code(KC_UP);
        ay++;
    }
}

static void ergokeeb_populate_factory_defaults(ergokeeb_eeprom_config_t *cfg) {
    static const uint8_t default_left_layers[ERGOKEEB_MAX_LAYERS]  = ERGOKEEB_LEFT_LAYER_MODES;
    static const uint8_t default_right_layers[ERGOKEEB_MAX_LAYERS] = ERGOKEEB_RIGHT_LAYER_MODES;

    memset(cfg, 0, sizeof(*cfg));
    cfg->magic                        = ERGOKEEB_EEPROM_MAGIC;
    cfg->version                      = ERGOKEEB_EEPROM_VERSION;
    cfg->left_default_mode            = (uint8_t)ERGOKEEB_LEFT_DEFAULT_MODE;
    cfg->left_layer_overrides_enable  = (ERGOKEEB_LEFT_LAYER_OVERRIDES_ENABLE != 0) ? 1 : 0;
    cfg->right_default_mode           = (uint8_t)ERGOKEEB_RIGHT_DEFAULT_MODE;
    cfg->right_layer_overrides_enable = (ERGOKEEB_RIGHT_LAYER_OVERRIDES_ENABLE != 0) ? 1 : 0;
    cfg->left_cpi                     = ERGOKEEB_LEFT_CPI;
    cfg->right_cpi                    = ERGOKEEB_RIGHT_CPI;
    cfg->snipe_cpi                    = ERGOKEEB_SNIPE_CPI;
    cfg->cpi_step                     = ERGOKEEB_CPI_STEP;
    cfg->left_divisor_v               = (uint8_t)ERGOKEEB_SCROLL_DIVISOR_V;
    cfg->left_divisor_h               = (uint8_t)ERGOKEEB_SCROLL_DIVISOR_H;
    cfg->left_flags                   = (uint8_t)(((ERGOKEEB_SCROLL_INVERT_V != 0) ? ERGOKEEB_SFLAG_INVERT_V : 0) |
                                ((ERGOKEEB_SCROLL_INVERT_H != 0) ? ERGOKEEB_SFLAG_INVERT_H : 0) |
                                ((ERGOKEEB_SCROLL_HORIZONTAL_ENABLE != 0) ? ERGOKEEB_SFLAG_HORIZ_ENABLE : 0) |
                                ((ERGOKEEB_SCROLL_AXIS_LOCK != 0) ? ERGOKEEB_SFLAG_AXIS_LOCK : 0));
    cfg->right_divisor_v              = (uint8_t)ERGOKEEB_RIGHT_SCROLL_DIVISOR_V;
    cfg->right_divisor_h              = (uint8_t)ERGOKEEB_RIGHT_SCROLL_DIVISOR_H;
    cfg->right_flags                  = (uint8_t)(((ERGOKEEB_RIGHT_SCROLL_INVERT_V != 0) ? ERGOKEEB_SFLAG_INVERT_V : 0) |
                                 ((ERGOKEEB_RIGHT_SCROLL_INVERT_H != 0) ? ERGOKEEB_SFLAG_INVERT_H : 0) |
                                 ((ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE != 0) ? ERGOKEEB_SFLAG_HORIZ_ENABLE : 0) |
                                 ((ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK != 0) ? ERGOKEEB_SFLAG_AXIS_LOCK : 0));
    cfg->auto_mouse_flags             = (uint8_t)(
#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
        ERGOKEEB_AMFLAG_ENABLED |
#endif
        ((ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE != 0) ? ERGOKEEB_AMFLAG_SCROLL_TRIG : 0) |
        ((ERGOKEEB_AM_TOGGLE_COMBO_ENABLE != 0) ? ERGOKEEB_AMFLAG_TOGGLE_COMBO : 0));
    cfg->auto_mouse_layer      = AUTO_MOUSE_DEFAULT_LAYER;
    cfg->auto_mouse_timeout_ms = AUTO_MOUSE_TIME;
    cfg->auto_mouse_threshold  = AUTO_MOUSE_THRESHOLD;
    cfg->am_toggle_key1        = ERGOKEEB_PACK_KEYPOS(ERGOKEEB_AM_TOGGLE_KEY1_ROW, ERGOKEEB_AM_TOGGLE_KEY1_COL);
    cfg->am_toggle_key2        = ERGOKEEB_PACK_KEYPOS(ERGOKEEB_AM_TOGGLE_KEY2_ROW, ERGOKEEB_AM_TOGGLE_KEY2_COL);
#ifdef ERGOKEEB_IS_CIRQUE_TRACKPAD
    cfg->trackpad_flags        = (uint8_t)(
        ERGOKEEB_TPFLAG_VALID
#    ifdef CIRQUE_PINNACLE_TAP_ENABLE
        | ERGOKEEB_TPFLAG_TAP_ENABLE
#    endif
#    ifdef POINTING_DEVICE_GESTURES_SCROLL_ENABLE
        | ERGOKEEB_TPFLAG_CIRCULAR_SCROLL
#    endif
#    if ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT != 0
        | ERGOKEEB_TPFLAG_CURSOR_GLIDE
#    endif
    );
#else
    cfg->trackpad_flags        = 0;
#endif
    memcpy(cfg->left_layer_modes, default_left_layers, ERGOKEEB_MAX_LAYERS);
    memcpy(cfg->right_layer_modes, default_right_layers, ERGOKEEB_MAX_LAYERS);
}

static bool ergokeeb_is_am_auto_active(void) {
#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
    return g_am_enabled && layer_state_is(g_am_layer) && !get_auto_mouse_toggle() && (get_auto_mouse_key_tracker() == 0);
#else
    return false;
#endif
}

static uint8_t ergokeeb_get_effective_active_layer(bool dismiss_lingering_am) {
    bool          am_auto     = ergokeeb_is_am_auto_active();
    layer_state_t am_bit      = (g_am_layer < ERGOKEEB_MAX_LAYERS) ? ((layer_state_t)1 << g_am_layer) : 0;
    layer_state_t user_layers = layer_state & ~am_bit;
#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
    if (dismiss_lingering_am && am_auto && user_layers != 0) {
        auto_mouse_layer_off();
    }
#endif
    return ergokeeb_resolve_active_layer((uint32_t)layer_state, (uint32_t)default_layer_state, g_am_layer, am_auto);
}

static uint8_t ergokeeb_get_active_layer_cb(void) {
    return ergokeeb_get_effective_active_layer(false);
}

static void ergokeeb_apply_hardware_cb(void) {
    ergokeeb_sync_active_cpi(ergokeeb_get_effective_active_layer(false), true);
#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
    auto_mouse_layer_off();
    set_auto_mouse_layer(g_am_layer);
    set_auto_mouse_timeout(g_am_timeout_ms);
    set_auto_mouse_enable(g_am_enabled);
#endif
#ifdef ERGOKEEB_IS_CIRQUE_TRACKPAD
#    if defined(CIRQUE_PINNACLE_TAP_ENABLE) && CIRQUE_PINNACLE_POSITION_MODE
    cirque_pinnacle_enable_tap((g_trackpad_flags & ERGOKEEB_TPFLAG_TAP_ENABLE) != 0);
#    endif
#    ifdef CIRQUE_PINNACLE_CIRCULAR_SCROLL_ENABLE
    cirque_pinnacle_enable_circular_scroll((g_trackpad_flags & ERGOKEEB_TPFLAG_CIRCULAR_SCROLL) != 0);
#    endif
#    ifdef POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE
    cirque_pinnacle_enable_cursor_glide((g_trackpad_flags & ERGOKEEB_TPFLAG_CURSOR_GLIDE) != 0);
#    endif
#endif
}

static void ergokeeb_save_eeprom_cb(const ergokeeb_eeprom_config_t *cfg) {
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 64
    eeconfig_update_user_datablock(cfg, 0, sizeof(ergokeeb_eeprom_config_t));
#else
    (void)cfg;
#endif
}

static void ergokeeb_apply_layer_rgb_cb(void) {
    uint8_t layer = get_highest_layer(layer_state | default_layer_state);
    ergokeeb_layer_rgb_apply_for_layer(&g_layer_rgb_rt, &g_layer_rgb, layer);
}

static void ergokeeb_save_layer_rgb_eeprom_cb(const ergokeeb_layer_rgb_eeprom_t *lrgb) {
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 96
    eeconfig_update_user_datablock(lrgb, ERGOKEEB_LAYER_RGB_EEPROM_OFFSET, sizeof(ergokeeb_layer_rgb_eeprom_t));
#else
    (void)lrgb;
#endif
}

static void ergokeeb_populate_layer_rgb_defaults_cb(ergokeeb_layer_rgb_eeprom_t *lrgb) {
    ergokeeb_layer_rgb_populate_defaults(lrgb);
}

static void ergokeeb_save_layer_cpi_eeprom_cb(const ergokeeb_layer_cpi_eeprom_t *lcpi) {
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 120
    eeconfig_update_user_datablock(lcpi, ERGOKEEB_LAYER_CPI_EEPROM_OFFSET, sizeof(ergokeeb_layer_cpi_eeprom_t));
#else
    (void)lcpi;
#endif
}

static void ergokeeb_populate_layer_cpi_defaults_cb(ergokeeb_layer_cpi_eeprom_t *lcpi) {
    ergokeeb_populate_layer_cpi_defaults(lcpi);
}

static void ergokeeb_save_cad_eeprom_cb(const ergokeeb_cad_config_eeprom_t *cad) {
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 122
    eeconfig_update_user_datablock(cad, ERGOKEEB_CAD_EEPROM_OFFSET, sizeof(ergokeeb_cad_config_eeprom_t));
#else
    (void)cad;
#endif
}

static void ergokeeb_populate_cad_defaults_cb(ergokeeb_cad_config_eeprom_t *cad) {
    ergokeeb_populate_cad_defaults(cad);
}

static ergokeeb_orient_eeprom_t g_orient_cfg;

static uint8_t ergokeeb_baked_left_orient(void) {
#if (defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)) || defined(POINTING_DEVICE_LEFT)
    uint8_t rot = 0;
#    if defined(POINTING_DEVICE_ROTATION_90)
    rot = 1;
#    elif defined(POINTING_DEVICE_ROTATION_180)
    rot = 2;
#    elif defined(POINTING_DEVICE_ROTATION_270)
    rot = 3;
#    endif
    bool inv_x =
#    if defined(POINTING_DEVICE_INVERT_X)
        true;
#    else
        false;
#    endif
    bool inv_y =
#    if defined(POINTING_DEVICE_INVERT_Y)
        true;
#    else
        false;
#    endif
    return ergokeeb_pack_orient(rot, inv_x, inv_y);
#else
    return ERGOKEEB_ORIENT_VALID;
#endif
}

static uint8_t ergokeeb_baked_right_orient(void) {
#if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
    uint8_t rot = 0;
#    if defined(POINTING_DEVICE_ROTATION_90_RIGHT)
    rot = 1;
#    elif defined(POINTING_DEVICE_ROTATION_180_RIGHT)
    rot = 2;
#    elif defined(POINTING_DEVICE_ROTATION_270_RIGHT)
    rot = 3;
#    endif
    bool inv_x =
#    if defined(POINTING_DEVICE_INVERT_X_RIGHT)
        true;
#    else
        false;
#    endif
    bool inv_y =
#    if defined(POINTING_DEVICE_INVERT_Y_RIGHT)
        true;
#    else
        false;
#    endif
    return ergokeeb_pack_orient(rot, inv_x, inv_y);
#elif !defined(POINTING_DEVICE_LEFT)
    // Single-side right sensor uses QMK's non-_RIGHT defines
    uint8_t rot = 0;
#    if defined(POINTING_DEVICE_ROTATION_90)
    rot = 1;
#    elif defined(POINTING_DEVICE_ROTATION_180)
    rot = 2;
#    elif defined(POINTING_DEVICE_ROTATION_270)
    rot = 3;
#    endif
    bool inv_x =
#    if defined(POINTING_DEVICE_INVERT_X)
        true;
#    else
        false;
#    endif
    bool inv_y =
#    if defined(POINTING_DEVICE_INVERT_Y)
        true;
#    else
        false;
#    endif
    return ergokeeb_pack_orient(rot, inv_x, inv_y);
#else
    return ERGOKEEB_ORIENT_VALID;
#endif
}

static void ergokeeb_populate_orient_defaults(ergokeeb_orient_eeprom_t *orient) {
    orient->magic        = ERGOKEEB_ORIENT_MAGIC;
    orient->left_orient  = ergokeeb_baked_left_orient();
    orient->right_orient = ergokeeb_baked_right_orient();
}

static void ergokeeb_save_orient_eeprom_cb(const ergokeeb_orient_eeprom_t *orient) {
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 126
    eeconfig_update_user_datablock(orient, ERGOKEEB_ORIENT_EEPROM_OFFSET, sizeof(ergokeeb_orient_eeprom_t));
#else
    (void)orient;
#endif
}

static void ergokeeb_populate_orient_defaults_cb(ergokeeb_orient_eeprom_t *orient) {
    ergokeeb_populate_orient_defaults(orient);
}

#ifdef OLED_ENABLE
#    define ERGOKEEB_RT_LIVE_OLED_CAP ERGOKEEB_CAP2_LIVE_OLED
static ergokeeb_live_oled_state_t g_live_oled = {0};

bool ergokeeb_live_oled_render_active(uint8_t active_layer) {
    if (!g_live_oled.enabled || g_live_oled.item_count == 0) {
        return false;
    }
    bool is_master = is_keyboard_master();
    bool show_here = (g_live_oled.side == 2) || (is_master && g_live_oled.side == 1) || (!is_master && g_live_oled.side == 0);
    if (!show_here) {
        return false;
    }

    static uint8_t  s_last_rev    = 0xFF;
    static int8_t   s_last_item   = -1;
    static uint8_t  s_anim_off    = 0;
    static uint32_t s_anim_timer  = 0;
    static uint8_t  s_slide_idx   = 0;
    static uint32_t s_slide_timer = 0;

    if (s_last_rev != g_live_oled.revision) {
        s_last_rev    = g_live_oled.revision;
        s_last_item   = -1;
        s_anim_off    = 0;
        s_anim_timer  = timer_read32();
        s_slide_idx   = 0;
        s_slide_timer = timer_read32();
    }

    int8_t target = (int8_t)g_live_oled.active_item;
    if (g_live_oled.play_mode == 1) {
        if (g_live_oled.item_count > 1 && timer_elapsed32(s_slide_timer) >= g_live_oled.slide_ms) {
            s_slide_timer = timer_read32();
            s_slide_idx   = (uint8_t)((s_slide_idx + 1) % g_live_oled.item_count);
        }
        target = (int8_t)s_slide_idx;
    } else if (g_live_oled.play_mode == 2) {
        int8_t mapped = (active_layer < ERGOKEEB_LIVE_OLED_LAYER_SLOTS) ? g_live_oled.layer_map[active_layer] : -1;
        target        = (mapped >= 0) ? mapped : g_live_oled.fallback_item;
    }

    if (target < 0 || target >= (int8_t)g_live_oled.item_count) {
        s_last_item = -1;
        return false;
    }

    uint8_t start = g_live_oled.item_start[target];
    uint8_t count = g_live_oled.item_frames[target];
    if (count == 0) count = 1;
    if (target != s_last_item) {
        s_last_item  = target;
        s_anim_off   = 0;
        s_anim_timer = timer_read32();
    } else if (count > 1) {
        uint16_t dly = g_live_oled.frame_delays[start + s_anim_off];
        if (dly < 30) dly = 100;
        if (timer_elapsed32(s_anim_timer) >= dly) {
            s_anim_timer = timer_read32();
            s_anim_off   = (uint8_t)((s_anim_off + 1) % count);
        }
    }

    oled_write_raw((const char *)g_live_oled.frames[start + s_anim_off], ERGOKEEB_LIVE_OLED_FRAME_BYTES);
    return true;
}
#else
#    define ERGOKEEB_RT_LIVE_OLED_CAP 0U
bool ergokeeb_live_oled_render_active(uint8_t active_layer) {
    (void)active_layer;
    return false;
}
#endif

static const ergokeeb_webhid_ctx_t g_webhid_ctx = {
    .left_cfg           = &g_left_scroll_config,
    .right_cfg          = &g_right_scroll_config,
    .tb_state           = &g_scroll_state,
    .am_enabled         = &g_am_enabled,
    .am_layer           = &g_am_layer,
    .am_timeout_ms      = &g_am_timeout_ms,
    .am_threshold            = &g_am_threshold,
    .scroll_triggers_am      = &g_scroll_triggers_am,
    .am_toggle_combo_enabled = &g_am_toggle_combo_enabled,
    .am_toggle_key1          = &g_am_toggle_key1,
    .am_toggle_key2          = &g_am_toggle_key2,
    .trackpad_flags          = &g_trackpad_flags,
    .layer_count             = ERGOKEEB_RT_LAYER_COUNT,
    .capabilities            = (uint8_t)(ERGOKEEB_RT_SIDE_CAPS | ERGOKEEB_CAP_PER_LAYER_4MODE | ERGOKEEB_RT_AM_CAP | ERGOKEEB_RT_EE_CAP | ERGOKEEB_CAP_AM_TOGGLE_COMBO | ERGOKEEB_RT_TP_CAP),
    .model_name         = ERGOKEEB_MODEL_NAME,
    .get_active_layer   = ergokeeb_get_active_layer_cb,
    .apply_hardware     = ergokeeb_apply_hardware_cb,
    .save_eeprom        = ergokeeb_save_eeprom_cb,
    .load_defaults      = ergokeeb_populate_factory_defaults,
    .layer_rgb               = &g_layer_rgb,
    .capabilities_ext        = (uint8_t)(ERGOKEEB_CAP2_LAYER_RGB | ERGOKEEB_CAP2_LAYER_CPI | ERGOKEEB_CAP2_ARROW_MODE | ERGOKEEB_CAP2_CAD_MODE | ERGOKEEB_CAP2_SENSOR_ORIENT | ERGOKEEB_RT_LIVE_OLED_CAP),
    .apply_layer_rgb         = ergokeeb_apply_layer_rgb_cb,
    .save_layer_rgb_eeprom   = ergokeeb_save_layer_rgb_eeprom_cb,
    .load_layer_rgb_defaults = ergokeeb_populate_layer_rgb_defaults_cb,
    .layer_cpi               = &g_layer_cpi,
    .save_layer_cpi_eeprom   = ergokeeb_save_layer_cpi_eeprom_cb,
    .load_layer_cpi_defaults = ergokeeb_populate_layer_cpi_defaults_cb,
    .cad_cfg                 = &g_cad_cfg,
    .save_cad_eeprom         = ergokeeb_save_cad_eeprom_cb,
    .load_cad_defaults       = ergokeeb_populate_cad_defaults_cb,
    .orient_cfg              = &g_orient_cfg,
    .save_orient_eeprom      = ergokeeb_save_orient_eeprom_cb,
    .load_orient_defaults    = ergokeeb_populate_orient_defaults_cb,
#ifdef OLED_ENABLE
    .live_oled               = &g_live_oled,
#else
    .live_oled               = NULL,
#endif
};

void ergokeeb_tb_runtime_init_eeprom(void) {
    ergokeeb_populate_orient_defaults(&g_orient_cfg);
    ergokeeb_save_orient_eeprom_cb(&g_orient_cfg);
    ergokeeb_populate_cad_defaults(&g_cad_cfg);
    ergokeeb_save_cad_eeprom_cb(&g_cad_cfg);
    ergokeeb_populate_layer_cpi_defaults(&g_layer_cpi);
    ergokeeb_save_layer_cpi_eeprom_cb(&g_layer_cpi);
    ergokeeb_eeprom_config_t defaults;
    ergokeeb_populate_factory_defaults(&defaults);
    ergokeeb_apply_eeprom_to_runtime(&defaults, &g_webhid_ctx);
    ergokeeb_save_eeprom_cb(&defaults);
    ergokeeb_layer_rgb_populate_defaults(&g_layer_rgb);
    ergokeeb_save_layer_rgb_eeprom_cb(&g_layer_rgb);
    ergokeeb_apply_layer_rgb_cb();
}

void ergokeeb_tb_runtime_post_init(void) {
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 126
    ergokeeb_orient_eeprom_t stored_orient;
    memset(&stored_orient, 0, sizeof(stored_orient));
    if (eeconfig_is_user_datablock_valid()) {
        eeconfig_read_user_datablock(&stored_orient, ERGOKEEB_ORIENT_EEPROM_OFFSET, sizeof(stored_orient));
    }
    if (ergokeeb_orient_is_valid(&stored_orient)) {
        g_orient_cfg = stored_orient;
    } else {
        ergokeeb_populate_orient_defaults(&g_orient_cfg);
        ergokeeb_save_orient_eeprom_cb(&g_orient_cfg);
    }
#else
    ergokeeb_populate_orient_defaults(&g_orient_cfg);
#endif
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 122
    ergokeeb_cad_config_eeprom_t stored_cad;
    memset(&stored_cad, 0, sizeof(stored_cad));
    if (eeconfig_is_user_datablock_valid()) {
        eeconfig_read_user_datablock(&stored_cad, ERGOKEEB_CAD_EEPROM_OFFSET, sizeof(stored_cad));
    }
    if (ergokeeb_cad_config_is_valid(&stored_cad)) {
        g_cad_cfg = stored_cad;
    } else {
        ergokeeb_populate_cad_defaults(&g_cad_cfg);
        ergokeeb_save_cad_eeprom_cb(&g_cad_cfg);
    }
#else
    ergokeeb_populate_cad_defaults(&g_cad_cfg);
#endif
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 120
    ergokeeb_layer_cpi_eeprom_t stored_lcpi;
    memset(&stored_lcpi, 0, sizeof(stored_lcpi));
    if (eeconfig_is_user_datablock_valid()) {
        eeconfig_read_user_datablock(&stored_lcpi, ERGOKEEB_LAYER_CPI_EEPROM_OFFSET, sizeof(stored_lcpi));
    }
    if (ergokeeb_layer_cpi_is_valid(&stored_lcpi)) {
        g_layer_cpi = stored_lcpi;
    } else {
        ergokeeb_populate_layer_cpi_defaults(&g_layer_cpi);
        ergokeeb_save_layer_cpi_eeprom_cb(&g_layer_cpi);
    }
#else
    ergokeeb_populate_layer_cpi_defaults(&g_layer_cpi);
#endif
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 64
    ergokeeb_eeprom_config_t stored;
    memset(&stored, 0, sizeof(stored));
    if (eeconfig_is_user_datablock_valid()) {
        eeconfig_read_user_datablock(&stored, 0, sizeof(stored));
    }
    if (ergokeeb_eeprom_is_valid(&stored)) {
        ergokeeb_apply_eeprom_to_runtime(&stored, &g_webhid_ctx);
    } else {
        ergokeeb_populate_factory_defaults(&stored);
        ergokeeb_apply_eeprom_to_runtime(&stored, &g_webhid_ctx);
        ergokeeb_save_eeprom_cb(&stored);
    }
#else
    ergokeeb_apply_hardware_cb();
#endif
#if defined(EECONFIG_USER_DATA_SIZE) && (EECONFIG_USER_DATA_SIZE) >= 96
    ergokeeb_layer_rgb_eeprom_t stored_lrgb;
    memset(&stored_lrgb, 0, sizeof(stored_lrgb));
    if (eeconfig_is_user_datablock_valid()) {
        eeconfig_read_user_datablock(&stored_lrgb, ERGOKEEB_LAYER_RGB_EEPROM_OFFSET, sizeof(stored_lrgb));
    }
    if (ergokeeb_layer_rgb_is_valid(&stored_lrgb)) {
        g_layer_rgb = stored_lrgb;
    } else {
        ergokeeb_layer_rgb_populate_defaults(&g_layer_rgb);
        ergokeeb_save_layer_rgb_eeprom_cb(&g_layer_rgb);
    }
#else
    ergokeeb_layer_rgb_populate_defaults(&g_layer_rgb);
#endif
    ergokeeb_apply_layer_rgb_cb();
}

void ergokeeb_tb_runtime_layer_state(layer_state_t state) {
    uint8_t top = get_highest_layer(state | default_layer_state);
    ergokeeb_layer_rgb_apply_for_layer(&g_layer_rgb_rt, &g_layer_rgb, top);
    ergokeeb_sync_active_cpi(ergokeeb_resolve_active_layer((uint32_t)state, (uint32_t)default_layer_state, g_am_layer, ergokeeb_is_am_auto_active()), false);
}

static void ergokeeb_process_report_side(bool is_left, report_mouse_t *rep, uint8_t active_layer) {
    ergokeeb_trackball_deltas_t d = {
        .x       = rep->x,
        .y       = rep->y,
        .h       = rep->h,
        .v       = rep->v,
        .arrow_x = 0,
        .arrow_y = 0,
        .buttons = rep->buttons,
    };
    if (is_left) {
        ergokeeb_apply_sensor_orient(&d.x, &d.y, ergokeeb_baked_left_orient(), g_orient_cfg.left_orient);
        ergokeeb_process_trackball_side(&g_scroll_state.left, &g_left_scroll_config, &d, active_layer);
    } else {
        ergokeeb_apply_sensor_orient(&d.x, &d.y, ergokeeb_baked_right_orient(), g_orient_cfg.right_orient);
        ergokeeb_process_trackball_side(&g_scroll_state.right, &g_right_scroll_config, &d, active_layer);
    }
    rep->x = (mouse_xy_report_t)d.x;
    rep->y = (mouse_xy_report_t)d.y;
    rep->h = (mouse_hv_report_t)d.h;
    rep->v = (mouse_hv_report_t)d.v;
    if (d.arrow_x != 0 || d.arrow_y != 0) {
        ergokeeb_emit_arrow_taps(d.arrow_x, d.arrow_y);
    }
}

static void ergokeeb_apply_cad_for_report(report_mouse_t *rep, bool is_left, ergokeeb_tb_mode_t cad_mode, bool interrupt_by_other) {
    bool cad_active = ergokeeb_mode_is_cad(cad_mode);
    bool is_pan     = (cad_mode == ERGOKEEB_TB_MODE_CAD_PAN);
    bool allow_zoom = (cad_mode == ERGOKEEB_TB_MODE_CAD_ORBIT);

    uint8_t *inj = is_left ? &g_cad_injected_buttons_l : &g_cad_injected_buttons_r;
    // Clear buttons injected by CAD on the previous tick (QMK preserves local_mouse_report.buttons)
    if (*inj != 0) {
        rep->buttons &= (uint8_t)~(*inj);
        *inj = 0;
    }

    const ergokeeb_side_scroll_config_t *scfg = is_left ? &g_left_scroll_config : &g_right_scroll_config;
    ergokeeb_cad_drag_step_out_t step = ergokeeb_cad_drag_step(
        &g_cad_drag,
        g_cad_cfg.profile,
        g_cad_cfg.release_ms,
        scfg->divisor_v,
        scfg->invert_v,
        cad_active,
        is_pan,
        allow_zoom,
        (int16_t)rep->x,
        (int16_t)rep->y,
        interrupt_by_other,
        timer_read()
    );
    ergokeeb_cad_apply_mod_diff(step.press_mods, step.release_mods);
    if (step.zero_xy) {
        rep->x = 0;
        rep->y = 0;
    } else if (cad_active) {
        if (g_cad_drag.gesture == ERGOKEEB_CAD_GESTURE_ORBIT) {
            if (g_cad_cfg.flags & ERGOKEEB_CADFLAG_INVERT_ORBIT_X) rep->x = (mouse_xy_report_t)(-rep->x);
            if (g_cad_cfg.flags & ERGOKEEB_CADFLAG_INVERT_ORBIT_Y) rep->y = (mouse_xy_report_t)(-rep->y);
        } else if (g_cad_drag.gesture == ERGOKEEB_CAD_GESTURE_PAN && (g_cad_cfg.flags & ERGOKEEB_CADFLAG_INVERT_PAN)) {
            rep->x = (mouse_xy_report_t)(-rep->x);
            rep->y = (mouse_xy_report_t)(-rep->y);
        }
    }
    if (step.zoom_v != 0) {
        rep->v = (mouse_hv_report_t)ergokeeb_clamp_i16((int32_t)rep->v + (int32_t)step.zoom_v, -127, 127);
    }
    *inj = step.hold_buttons;
    rep->buttons |= step.hold_buttons;
}

report_mouse_t ergokeeb_tb_runtime_task_single(report_mouse_t mouse_report) {
    uint8_t active_layer = ergokeeb_get_effective_active_layer(true);
    ergokeeb_sync_active_cpi(active_layer, false);
#if defined(POINTING_DEVICE_LEFT)
    const bool         is_left = true;
    ergokeeb_tb_mode_t mode    = ergokeeb_get_effective_mode(&g_scroll_state.left, &g_left_scroll_config, active_layer);
    ergokeeb_process_report_side(true, &mouse_report, active_layer);
#else
    const bool         is_left = false;
    ergokeeb_tb_mode_t mode    = ergokeeb_get_effective_mode(&g_scroll_state.right, &g_right_scroll_config, active_layer);
    ergokeeb_process_report_side(false, &mouse_report, active_layer);
#endif
    ergokeeb_apply_cad_for_report(&mouse_report, is_left, mode, false);
    return mouse_report;
}

#if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
static void ergokeeb_process_combined_sides(report_mouse_t *left_report, report_mouse_t *right_report) {
    uint8_t active_layer = ergokeeb_get_effective_active_layer(true);
    ergokeeb_sync_active_cpi(active_layer, false);
    ergokeeb_tb_mode_t l_mode = ergokeeb_get_effective_mode(&g_scroll_state.left, &g_left_scroll_config, active_layer);
    ergokeeb_tb_mode_t r_mode = ergokeeb_get_effective_mode(&g_scroll_state.right, &g_right_scroll_config, active_layer);
    ergokeeb_process_report_side(true, left_report, active_layer);
    ergokeeb_process_report_side(false, right_report, active_layer);

    bool l_cad = ergokeeb_mode_is_cad(l_mode);
    bool r_cad = ergokeeb_mode_is_cad(r_mode);
    if (l_cad && r_cad) {
        ergokeeb_cad_dual_action_t act = ergokeeb_cad_dual_arbitrate(
            &g_cad_active_side,
            g_cad_drag.active,
            (int16_t)left_report->x,
            (int16_t)left_report->y,
            (int16_t)right_report->x,
            (int16_t)right_report->y
        );
        if (act == ERGOKEEB_CAD_DUAL_RUN_LEFT) {
            if (g_cad_injected_buttons_r != 0) {
                right_report->buttons &= (uint8_t)~g_cad_injected_buttons_r;
                g_cad_injected_buttons_r = 0;
            }
            right_report->x = 0;
            right_report->y = 0;
            ergokeeb_apply_cad_for_report(left_report, true, l_mode, false);
        } else if (act == ERGOKEEB_CAD_DUAL_RUN_RIGHT) {
            if (g_cad_injected_buttons_l != 0) {
                left_report->buttons &= (uint8_t)~g_cad_injected_buttons_l;
                g_cad_injected_buttons_l = 0;
            }
            left_report->x = 0;
            left_report->y = 0;
            ergokeeb_apply_cad_for_report(right_report, false, r_mode, false);
        } else if (act == ERGOKEEB_CAD_DUAL_HANDOFF_R) {
            if (g_cad_injected_buttons_r != 0) {
                right_report->buttons &= (uint8_t)~g_cad_injected_buttons_r;
                g_cad_injected_buttons_r = 0;
            }
            right_report->x = 0;
            right_report->y = 0;
            ergokeeb_apply_cad_for_report(left_report, true, l_mode, true);
        } else if (act == ERGOKEEB_CAD_DUAL_HANDOFF_L) {
            if (g_cad_injected_buttons_l != 0) {
                left_report->buttons &= (uint8_t)~g_cad_injected_buttons_l;
                g_cad_injected_buttons_l = 0;
            }
            left_report->x = 0;
            left_report->y = 0;
            ergokeeb_apply_cad_for_report(right_report, false, r_mode, true);
        }
    } else if (l_cad) {
        g_cad_active_side = 0;
        if (g_cad_injected_buttons_r != 0) {
            right_report->buttons &= (uint8_t)~g_cad_injected_buttons_r;
            g_cad_injected_buttons_r = 0;
        }
        bool other_cursor = (r_mode == ERGOKEEB_TB_MODE_CURSOR) && (abs(right_report->x) + abs(right_report->y) >= 2);
        ergokeeb_apply_cad_for_report(left_report, true, l_mode, other_cursor);
    } else if (r_cad) {
        g_cad_active_side = 1;
        if (g_cad_injected_buttons_l != 0) {
            left_report->buttons &= (uint8_t)~g_cad_injected_buttons_l;
            g_cad_injected_buttons_l = 0;
        }
        bool other_cursor = (l_mode == ERGOKEEB_TB_MODE_CURSOR) && (abs(left_report->x) + abs(left_report->y) >= 2);
        ergokeeb_apply_cad_for_report(right_report, false, r_mode, other_cursor);
    } else {
        if (g_cad_injected_buttons_r != 0) {
            right_report->buttons &= (uint8_t)~g_cad_injected_buttons_r;
            g_cad_injected_buttons_r = 0;
        }
        ergokeeb_apply_cad_for_report(left_report, true, ERGOKEEB_TB_MODE_CURSOR, false);
    }
}

report_mouse_t ergokeeb_tb_runtime_task_combined(report_mouse_t left_report, report_mouse_t right_report) {
    ergokeeb_process_combined_sides(&left_report, &right_report);
    return pointing_device_combine_reports(left_report, right_report);
}
#endif

bool ergokeeb_tb_runtime_process_record(uint16_t keycode, keyrecord_t *record) {
    (void)keycode;
    if (!IS_KEYEVENT(record->event)) {
        return true;
    }
    ergokeeb_am_combo_result_t res = ergokeeb_am_combo_process(
        &g_am_combo_state,
        g_am_toggle_combo_enabled,
        g_am_toggle_key1,
        g_am_toggle_key2,
        record->event.key.row,
        record->event.key.col,
        record->event.pressed
    );
    if (res == ERGOKEEB_AM_COMBO_TOGGLED) {
        g_am_enabled = !g_am_enabled;
#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
        if (!g_am_enabled) {
            auto_mouse_layer_off();
        }
        set_auto_mouse_enable(g_am_enabled);
#endif
        return false;
    }
    if (res == ERGOKEEB_AM_COMBO_SWALLOW) {
        return false;
    }
    return true;
}

bool ergokeeb_tb_runtime_hid(uint8_t *data, uint8_t length) {
    return ergokeeb_webhid_handle_packet(data, length, &g_webhid_ctx);
}

#if defined(VIA_ENABLE)
void raw_hid_receive_kb(uint8_t *data, uint8_t length) {
    if (!ergokeeb_tb_runtime_hid(data, length)) {
        data[0] = id_unhandled;
    }
}
#endif

#if defined(POINTING_DEVICE_AUTO_MOUSE_ENABLE) && !(defined(ERGOKEEB_IS_CIRQUE_TRACKPAD) && CIRQUE_PINNACLE_POSITION_MODE)
bool auto_mouse_activation(report_mouse_t mouse_report) {
    static int16_t accum_x = 0;
    static int16_t accum_y = 0;
    static int16_t accum_h = 0;
    static int16_t accum_v = 0;

    if (g_cad_drag.active) {
        accum_x = 0; accum_y = 0; accum_h = 0; accum_v = 0;
        return false;
    }

    // Never let Auto-Mouse layer interrupt/shadow an active user layer (e.g. L1 _NAV scroll mode)
    layer_state_t am_bit = (g_am_layer < ERGOKEEB_MAX_LAYERS) ? ((layer_state_t)1 << g_am_layer) : 0;
    if ((layer_state & ~am_bit) != 0) {
        accum_x = 0;
        accum_y = 0;
        accum_h = 0;
        accum_v = 0;
        return false;
    }

    bool has_xy = (mouse_report.x != 0 || mouse_report.y != 0);
    bool has_hv = (mouse_report.h != 0 || mouse_report.v != 0);

    if (!has_xy) {
        accum_x = 0;
        accum_y = 0;
    } else {
        accum_x += mouse_report.x;
        accum_y += mouse_report.y;
    }

    if (g_scroll_triggers_am && has_hv) {
        accum_h += mouse_report.h;
        accum_v += mouse_report.v;
    } else {
        accum_h = 0;
        accum_v = 0;
    }

    int16_t thresh = (int16_t)g_am_threshold;
    bool    hit_xy = (abs(accum_x) >= thresh || abs(accum_y) >= thresh);
    bool    hit_hv = g_scroll_triggers_am && (abs(accum_h) >= 1 || abs(accum_v) >= 1);

    if (hit_xy || hit_hv || mouse_report.buttons) {
        accum_x = 0;
        accum_y = 0;
        accum_h = 0;
        accum_v = 0;
        return true;
    }
    return false;
}
#endif

#ifndef ERGOKEEB_TB_CUSTOM_KB_HOOKS
void eeconfig_init_kb(void) {
    ergokeeb_tb_runtime_init_eeprom();
    eeconfig_init_user();
}

void keyboard_post_init_kb(void) {
    keyboard_post_init_user();
    // Apply EEPROM/default trackball & auto-mouse settings AFTER keymap init
    // so live config.ergokeeb.com edits always win over legacy hardcoded timeouts.
    ergokeeb_tb_runtime_post_init();
}

bool process_record_kb(uint16_t keycode, keyrecord_t *record) {
    if (!ergokeeb_tb_runtime_process_record(keycode, record)) {
        return false;
    }
    return process_record_user(keycode, record);
}

layer_state_t layer_state_set_kb(layer_state_t state) {
    state = layer_state_set_user(state);
    ergokeeb_tb_runtime_layer_state(state);
    return state;
}

layer_state_t default_layer_state_set_kb(layer_state_t state) {
    state = default_layer_state_set_user(state);
    ergokeeb_layer_rgb_apply_for_layer(&g_layer_rgb_rt, &g_layer_rgb, get_highest_layer(layer_state | state));
    return state;
}

#    if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
#        ifndef ERGOKEEB_TB_SKIP_COMBINED_KB
report_mouse_t pointing_device_task_combined_kb(report_mouse_t left_report, report_mouse_t right_report) {
    ergokeeb_process_combined_sides(&left_report, &right_report);
    return pointing_device_task_combined_user(left_report, right_report);
}
#        endif
#    else
report_mouse_t pointing_device_task_kb(report_mouse_t mouse_report) {
    mouse_report = ergokeeb_tb_runtime_task_single(mouse_report);
    return pointing_device_task_user(mouse_report);
}
#    endif
#endif // ERGOKEEB_TB_CUSTOM_KB_HOOKS

#endif // POINTING_DEVICE_ENABLE
