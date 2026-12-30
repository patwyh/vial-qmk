// Copyright 2026 ErgoKeeb
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shared ErgoKeeb Live WebHID & Persistent EEPROM Protocol (v1)
// Coexists cleanly with VIA & Vial on QMK Raw HID (usagePage 0xFF60, usage 0x61).

#pragma once
#ifndef ERGOKEEB_WEBHID_H
#define ERGOKEEB_WEBHID_H

#include <stdbool.h>
#include <stdint.h>
#include <string.h>

#include "trackball_scroll.h"

#define ERGOKEEB_HID_CMD_ID           0xE0
#define ERGOKEEB_HID_PROTOCOL_VERSION 1
#define ERGOKEEB_EEPROM_MAGIC         0x454B // "EK"
#define ERGOKEEB_EEPROM_VERSION       1

// Capabilities bitmask returned by EK_HID_GET_INFO
#define ERGOKEEB_CAP_DUAL_TRACKBALL   (1U << 0)
#define ERGOKEEB_CAP_AUTO_MOUSE       (1U << 1)
#define ERGOKEEB_CAP_PER_LAYER_4MODE  (1U << 2)
#define ERGOKEEB_CAP_EEPROM_PERSIST   (1U << 3)
#define ERGOKEEB_CAP_LEFT_TRACKBALL   (1U << 4)
#define ERGOKEEB_CAP_RIGHT_TRACKBALL  (1U << 5)
#define ERGOKEEB_CAP_AM_TOGGLE_COMBO  (1U << 6)
#define ERGOKEEB_CAP_TRACKPAD         (1U << 7)

// Scroll flags bitmask (used in left_flags / right_flags)
#define ERGOKEEB_SFLAG_INVERT_V       (1U << 0)
#define ERGOKEEB_SFLAG_INVERT_H       (1U << 1)
#define ERGOKEEB_SFLAG_HORIZ_ENABLE   (1U << 2)
#define ERGOKEEB_SFLAG_AXIS_LOCK      (1U << 3)

// Auto-mouse flags bitmask
#define ERGOKEEB_AMFLAG_ENABLED       (1U << 0)
#define ERGOKEEB_AMFLAG_SCROLL_TRIG   (1U << 1)
#define ERGOKEEB_AMFLAG_TOGGLE_COMBO  (1U << 2)

// Cirque Pinnacle trackpad gesture flags bitmask (bit 7 = valid sentinel)
#define ERGOKEEB_TPFLAG_TAP_ENABLE      (1U << 0)
#define ERGOKEEB_TPFLAG_CIRCULAR_SCROLL (1U << 1)
#define ERGOKEEB_TPFLAG_CURSOR_GLIDE    (1U << 2)
#define ERGOKEEB_TPFLAG_VALID           (1U << 7)
#define ERGOKEEB_TPFLAG_MASK            (ERGOKEEB_TPFLAG_TAP_ENABLE | ERGOKEEB_TPFLAG_CIRCULAR_SCROLL | ERGOKEEB_TPFLAG_CURSOR_GLIDE | ERGOKEEB_TPFLAG_VALID)

// Per-Layer RGB constants & flags (returned in GET_INFO data[31])
#define ERGOKEEB_LAYER_RGB_MAX_LAYERS    8
#define ERGOKEEB_LAYER_RGB_EEPROM_OFFSET 64
#define ERGOKEEB_LAYER_RGB_MAGIC         0x4C52 // "LR"

#define ERGOKEEB_CAP2_LAYER_RGB          (1U << 0)
#define ERGOKEEB_CAP2_LAYER_CPI          (1U << 1)
#define ERGOKEEB_CAP2_ARROW_MODE         (1U << 2)
#define ERGOKEEB_CAP2_CAD_MODE           (1U << 3)
#define ERGOKEEB_CAP2_SENSOR_ORIENT      (1U << 4)
#define ERGOKEEB_CAP2_LIVE_OLED          (1U << 5)

// Live WebHID OLED Media constants (RAM streaming; no EEPROM footprint)
#define ERGOKEEB_LIVE_OLED_MAX_FRAMES    8
#define ERGOKEEB_LIVE_OLED_FRAME_BYTES   512
#define ERGOKEEB_LIVE_OLED_MAX_ITEMS     8
#define ERGOKEEB_LIVE_OLED_CHUNK_BYTES   24
#define ERGOKEEB_LIVE_OLED_LAYER_SLOTS   8

// Sensor Orientation EEPROM block (stored at offset 122 inside EECONFIG_USER_DATA_SIZE >= 126)
#define ERGOKEEB_ORIENT_EEPROM_OFFSET    122
#define ERGOKEEB_ORIENT_MAGIC            0x454FU // "EO"

// CAD 3D Navigation EEPROM block (stored at offset 116 inside EECONFIG_USER_DATA_SIZE >= 122)
#define ERGOKEEB_CAD_EEPROM_OFFSET       116
#define ERGOKEEB_CAD_MAGIC               0x4344 // "CD"

// Per-Layer CPI constants & flags (stored at offset 96 inside EECONFIG_USER_DATA_SIZE >= 120)
#define ERGOKEEB_LAYER_CPI_MAX_LAYERS    8
#define ERGOKEEB_LAYER_CPI_EEPROM_OFFSET 96
#define ERGOKEEB_LAYER_CPI_MAGIC         0x4350 // "CP"

#define ERGOKEEB_LCPI_LEFT_ENABLE        (1U << 0)
#define ERGOKEEB_LCPI_RIGHT_ENABLE       (1U << 1)
#define ERGOKEEB_LCPI_VALID              (1U << 7)
#define ERGOKEEB_LCPI_FLAGS_MASK         (ERGOKEEB_LCPI_LEFT_ENABLE | ERGOKEEB_LCPI_RIGHT_ENABLE | ERGOKEEB_LCPI_VALID)

#define ERGOKEEB_LRGB_ENABLED            (1U << 0)
#define ERGOKEEB_LRGB_TINT_ONLY          (1U << 1)
#define ERGOKEEB_LRGB_USE_GLOBAL_VAL     (1U << 2)
#define ERGOKEEB_LRGB_VALID              (1U << 7)
#define ERGOKEEB_LRGB_FLAGS_MASK         (ERGOKEEB_LRGB_ENABLED | ERGOKEEB_LRGB_TINT_ONLY | ERGOKEEB_LRGB_USE_GLOBAL_VAL | ERGOKEEB_LRGB_VALID)

// Packed matrix position helper (4-bit row [0..15] | 4-bit col [0..15])
#define ERGOKEEB_PACK_KEYPOS(row, col) ((uint8_t)((((uint8_t)(row) & 0x0FU) << 4) | ((uint8_t)(col) & 0x0FU)))
#define ERGOKEEB_KEYPOS_ROW(packed)    ((uint8_t)(((uint8_t)(packed) >> 4) & 0x0FU))
#define ERGOKEEB_KEYPOS_COL(packed)    ((uint8_t)((uint8_t)(packed) & 0x0FU))

typedef enum {
    ERGOKEEB_AM_COMBO_PASSTHROUGH = 0,
    ERGOKEEB_AM_COMBO_TOGGLED     = 1,
    ERGOKEEB_AM_COMBO_SWALLOW     = 2,
} ergokeeb_am_combo_result_t;

typedef struct {
    bool key1_down;
    bool key2_down;
    bool fired;
    bool suppress_key1_up;
    bool suppress_key2_up;
} ergokeeb_am_combo_state_t;

static inline ergokeeb_am_combo_result_t ergokeeb_am_combo_process(
    ergokeeb_am_combo_state_t *st,
    bool                       enabled,
    uint8_t                    key1_packed,
    uint8_t                    key2_packed,
    uint8_t                    row,
    uint8_t                    col,
    bool                       pressed
) {
    if (!enabled || key1_packed == key2_packed) {
        st->key1_down        = false;
        st->key2_down        = false;
        st->fired            = false;
        st->suppress_key1_up = false;
        st->suppress_key2_up = false;
        return ERGOKEEB_AM_COMBO_PASSTHROUGH;
    }

    uint8_t pos   = ERGOKEEB_PACK_KEYPOS(row, col);
    bool    is_k1 = (pos == key1_packed);
    bool    is_k2 = (pos == key2_packed);
    if (!is_k1 && !is_k2) {
        return ERGOKEEB_AM_COMBO_PASSTHROUGH;
    }

    if (pressed) {
        if (is_k1) {
            st->key1_down = true;
            if (st->key2_down && !st->fired) {
                st->fired            = true;
                st->suppress_key1_up = true;
                return ERGOKEEB_AM_COMBO_TOGGLED;
            }
        } else {
            st->key2_down = true;
            if (st->key1_down && !st->fired) {
                st->fired            = true;
                st->suppress_key2_up = true;
                return ERGOKEEB_AM_COMBO_TOGGLED;
            }
        }
        return ERGOKEEB_AM_COMBO_PASSTHROUGH;
    }

    // Key released: re-arm combo and swallow release of the triggering key
    bool swallow = false;
    if (is_k1) {
        st->key1_down = false;
        if (st->suppress_key1_up) {
            st->suppress_key1_up = false;
            swallow              = true;
        }
    } else {
        st->key2_down = false;
        if (st->suppress_key2_up) {
            st->suppress_key2_up = false;
            swallow              = true;
        }
    }
    if (!st->key1_down || !st->key2_down) {
        st->fired = false;
    }
    return swallow ? ERGOKEEB_AM_COMBO_SWALLOW : ERGOKEEB_AM_COMBO_PASSTHROUGH;
}

enum ergokeeb_hid_subcmd {
    EK_HID_GET_INFO        = 0x01,
    EK_HID_GET_CORE_CONFIG = 0x02,
    EK_HID_SET_CORE_CONFIG = 0x03,
    EK_HID_GET_LAYER_MODES = 0x04,
    EK_HID_SET_LAYER_MODES = 0x05,
    EK_HID_SAVE_EEPROM     = 0x06,
    EK_HID_RESET_DEFAULTS  = 0x07,
    EK_HID_GET_LAYER_RGB   = 0x08,
    EK_HID_SET_LAYER_RGB   = 0x09,
    EK_HID_GET_LAYER_CPI   = 0x0A,
    EK_HID_SET_LAYER_CPI   = 0x0B,
    EK_HID_GET_CAD_CONFIG  = 0x0C,
    EK_HID_SET_CAD_CONFIG  = 0x0D,
    EK_HID_GET_ORIENT      = 0x0E,
    EK_HID_SET_ORIENT      = 0x0F,
    EK_HID_SET_DISPLAY_CFG     = 0x10,
    EK_HID_WRITE_DISPLAY_CHUNK = 0x11,
    EK_HID_CLEAR_DISPLAY_MEDIA = 0x12,
};

enum ergokeeb_hid_status {
    EK_HID_OK          = 0x00,
    EK_HID_ERR_SUBCMD  = 0x01,
    EK_HID_ERR_PARAM   = 0x02,
    EK_HID_ERR_LENGTH  = 0x03,
};

// Persistent 62-byte packed EEPROM block (fits inside EECONFIG_USER_DATA_SIZE = 64)
typedef struct __attribute__((packed)) {
    uint16_t magic;
    uint8_t  version;
    uint8_t  left_default_mode;
    uint8_t  left_layer_overrides_enable;
    uint8_t  right_default_mode;
    uint8_t  right_layer_overrides_enable;
    uint16_t left_cpi;
    uint16_t right_cpi;
    uint16_t snipe_cpi;
    uint16_t cpi_step;
    uint8_t  left_divisor_v;
    uint8_t  left_divisor_h;
    uint8_t  left_flags;
    uint8_t  right_divisor_v;
    uint8_t  right_divisor_h;
    uint8_t  right_flags;
    uint8_t  auto_mouse_flags;
    uint8_t  auto_mouse_layer;
    uint16_t auto_mouse_timeout_ms;
    uint8_t  auto_mouse_threshold;
    uint8_t  left_layer_modes[ERGOKEEB_MAX_LAYERS];
    uint8_t  right_layer_modes[ERGOKEEB_MAX_LAYERS];
    uint8_t  am_toggle_key1;
    uint8_t  am_toggle_key2;
    uint8_t  trackpad_flags;
} ergokeeb_eeprom_config_t;

_Static_assert(sizeof(ergokeeb_eeprom_config_t) <= 64, "ergokeeb_eeprom_config_t exceeds 64-byte EECONFIG_USER_DATA_SIZE");

// Persistent 28-byte packed Per-Layer RGB block (stored at offset 64 inside EECONFIG_USER_DATA_SIZE >= 96)
typedef struct __attribute__((packed)) {
    uint16_t magic;
    uint8_t  flags;
    uint8_t  active_mask;
    uint8_t  hsv[ERGOKEEB_LAYER_RGB_MAX_LAYERS][3];
} ergokeeb_layer_rgb_eeprom_t;

_Static_assert(sizeof(ergokeeb_layer_rgb_eeprom_t) == 28, "ergokeeb_layer_rgb_eeprom_t must be 28 bytes");

static inline bool ergokeeb_layer_rgb_is_valid(const ergokeeb_layer_rgb_eeprom_t *lrgb) {
    return lrgb && lrgb->magic == ERGOKEEB_LAYER_RGB_MAGIC && ((lrgb->flags & ERGOKEEB_LRGB_VALID) != 0);
}

// Persistent 19-byte packed Per-Layer CPI block (stored at offset 96 inside EECONFIG_USER_DATA_SIZE >= 120)
// Values are stored in 50-CPI units (0 = inherit default CPI, 2..255 => 100..12750 CPI)
typedef struct __attribute__((packed)) {
    uint16_t magic;
    uint8_t  flags;
    uint8_t  left_cpi_div50[ERGOKEEB_LAYER_CPI_MAX_LAYERS];
    uint8_t  right_cpi_div50[ERGOKEEB_LAYER_CPI_MAX_LAYERS];
} ergokeeb_layer_cpi_eeprom_t;

_Static_assert(sizeof(ergokeeb_layer_cpi_eeprom_t) == 19, "ergokeeb_layer_cpi_eeprom_t must be 19 bytes");

static inline bool ergokeeb_layer_cpi_is_valid(const ergokeeb_layer_cpi_eeprom_t *lcpi) {
    return lcpi && lcpi->magic == ERGOKEEB_LAYER_CPI_MAGIC && ((lcpi->flags & ERGOKEEB_LCPI_VALID) != 0);
}

// Persistent 6-byte packed CAD 3D Navigation block (stored at offset 116 inside EECONFIG_USER_DATA_SIZE >= 122)
typedef struct __attribute__((packed)) {
    uint16_t magic;
    uint8_t  profile;
    uint8_t  flags;
    uint16_t release_ms;
} ergokeeb_cad_config_eeprom_t;

_Static_assert(sizeof(ergokeeb_cad_config_eeprom_t) == 6, "ergokeeb_cad_config_eeprom_t must be 6 bytes");
_Static_assert(ERGOKEEB_CAD_EEPROM_OFFSET + sizeof(ergokeeb_cad_config_eeprom_t) <= 128, "CAD config exceeds 128-byte EECONFIG_USER_DATA_SIZE");

static inline bool ergokeeb_cad_config_is_valid(const ergokeeb_cad_config_eeprom_t *cad) {
    return cad && cad->magic == ERGOKEEB_CAD_MAGIC && ((cad->flags & ERGOKEEB_CADFLAG_VALID) != 0);
}

// Persistent 4-byte packed Sensor Orientation block (stored at offset 122 inside EECONFIG_USER_DATA_SIZE >= 126)
typedef struct __attribute__((packed)) {
    uint16_t magic;
    uint8_t  left_orient;
    uint8_t  right_orient;
} ergokeeb_orient_eeprom_t;

_Static_assert(sizeof(ergokeeb_orient_eeprom_t) == 4, "ergokeeb_orient_eeprom_t must be 4 bytes");
_Static_assert(ERGOKEEB_ORIENT_EEPROM_OFFSET + sizeof(ergokeeb_orient_eeprom_t) <= 128, "Orientation config exceeds 128-byte EECONFIG_USER_DATA_SIZE");

typedef struct {
    bool     enabled;
    uint8_t  play_mode; // 0=single, 1=slideshow, 2=per_layer
    uint8_t  side;      // 0=slave, 1=master, 2=both
    uint8_t  item_count;
    uint8_t  active_item;
    int8_t   fallback_item; // -1 = normal HUD
    uint16_t slide_ms;
    int8_t   layer_map[ERGOKEEB_LIVE_OLED_LAYER_SLOTS];
    uint8_t  item_start[ERGOKEEB_LIVE_OLED_MAX_ITEMS];
    uint8_t  item_frames[ERGOKEEB_LIVE_OLED_MAX_ITEMS];
    uint16_t frame_delays[ERGOKEEB_LIVE_OLED_MAX_FRAMES];
    uint8_t  frames[ERGOKEEB_LIVE_OLED_MAX_FRAMES][ERGOKEEB_LIVE_OLED_FRAME_BYTES];
    uint8_t  revision;
} ergokeeb_live_oled_state_t;

static inline bool ergokeeb_orient_is_valid(const ergokeeb_orient_eeprom_t *orient) {
    return orient && orient->magic == ERGOKEEB_ORIENT_MAGIC &&
           ((orient->left_orient & ERGOKEEB_ORIENT_VALID) != 0) &&
           ((orient->right_orient & ERGOKEEB_ORIENT_VALID) != 0);
}

static inline uint16_t ergokeeb_resolve_layer_cpi(
    const ergokeeb_layer_cpi_eeprom_t *lcpi,
    bool                               is_left,
    uint8_t                            layer,
    uint16_t                           default_cpi
) {
    if (!lcpi || layer >= ERGOKEEB_LAYER_CPI_MAX_LAYERS) {
        return default_cpi;
    }
    uint8_t en_flag = is_left ? ERGOKEEB_LCPI_LEFT_ENABLE : ERGOKEEB_LCPI_RIGHT_ENABLE;
    if ((lcpi->flags & en_flag) == 0) {
        return default_cpi;
    }
    uint8_t raw = is_left ? lcpi->left_cpi_div50[layer] : lcpi->right_cpi_div50[layer];
    if (raw == 0) {
        return default_cpi;
    }
    return ergokeeb_clamp_cpi((int32_t)raw * 50);
}

typedef struct {
    ergokeeb_side_scroll_config_t   *left_cfg;
    ergokeeb_side_scroll_config_t   *right_cfg;
    ergokeeb_dual_trackball_state_t *tb_state;
    bool                            *am_enabled;
    uint8_t                         *am_layer;
    uint16_t                        *am_timeout_ms;
    uint8_t                         *am_threshold;
    bool                            *scroll_triggers_am;
    bool                            *am_toggle_combo_enabled;
    uint8_t                         *am_toggle_key1;
    uint8_t                         *am_toggle_key2;
    uint8_t                         *trackpad_flags;
    uint8_t                          layer_count;
    uint8_t                          capabilities;
    const char                      *model_name;
    uint8_t (*get_active_layer)(void);
    void (*apply_hardware)(void);
    void (*save_eeprom)(const ergokeeb_eeprom_config_t *cfg);
    void (*load_defaults)(ergokeeb_eeprom_config_t *cfg);
    ergokeeb_layer_rgb_eeprom_t     *layer_rgb;
    uint8_t                          capabilities_ext;
    void (*apply_layer_rgb)(void);
    void (*save_layer_rgb_eeprom)(const ergokeeb_layer_rgb_eeprom_t *lrgb);
    void (*load_layer_rgb_defaults)(ergokeeb_layer_rgb_eeprom_t *lrgb);
    ergokeeb_layer_cpi_eeprom_t     *layer_cpi;
    void (*save_layer_cpi_eeprom)(const ergokeeb_layer_cpi_eeprom_t *lcpi);
    void (*load_layer_cpi_defaults)(ergokeeb_layer_cpi_eeprom_t *lcpi);
    ergokeeb_cad_config_eeprom_t    *cad_cfg;
    void (*save_cad_eeprom)(const ergokeeb_cad_config_eeprom_t *cad);
    void (*load_cad_defaults)(ergokeeb_cad_config_eeprom_t *cad);
    ergokeeb_orient_eeprom_t        *orient_cfg;
    void (*save_orient_eeprom)(const ergokeeb_orient_eeprom_t *orient);
    void (*load_orient_defaults)(ergokeeb_orient_eeprom_t *orient);
    ergokeeb_live_oled_state_t      *live_oled;
} ergokeeb_webhid_ctx_t;

static inline uint8_t ergokeeb_clamp_u8(uint8_t v, uint8_t lo, uint8_t hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}

static inline uint16_t ergokeeb_clamp_u16(uint16_t v, uint16_t lo, uint16_t hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}

static inline uint8_t ergokeeb_sanitize_mode(uint8_t m, uint8_t fallback) {
    return (m <= ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY) ? m : fallback;
}

static inline uint8_t ergokeeb_sanitize_layer_mode(uint8_t m) {
    if (m == ERGOKEEB_TB_MODE_INHERIT || m <= ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY) {
        return m;
    }
    return ERGOKEEB_TB_MODE_INHERIT;
}

static inline uint16_t ergokeeb_read_u16_le(const uint8_t *p) {
    return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static inline void ergokeeb_write_u16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xFF);
    p[1] = (uint8_t)((v >> 8) & 0xFF);
}

static inline bool ergokeeb_eeprom_is_valid(const ergokeeb_eeprom_config_t *cfg) {
    return cfg->magic == ERGOKEEB_EEPROM_MAGIC && cfg->version == ERGOKEEB_EEPROM_VERSION;
}

static inline void ergokeeb_sanitize_eeprom_config(ergokeeb_eeprom_config_t *cfg) {
    cfg->magic                        = ERGOKEEB_EEPROM_MAGIC;
    cfg->version                      = ERGOKEEB_EEPROM_VERSION;
    cfg->left_default_mode            = ergokeeb_sanitize_mode(cfg->left_default_mode, ERGOKEEB_TB_MODE_SCROLL);
    cfg->left_layer_overrides_enable  = cfg->left_layer_overrides_enable ? 1 : 0;
    cfg->right_default_mode           = ergokeeb_sanitize_mode(cfg->right_default_mode, ERGOKEEB_TB_MODE_CURSOR);
    cfg->right_layer_overrides_enable = cfg->right_layer_overrides_enable ? 1 : 0;
    cfg->left_cpi                     = ergokeeb_clamp_cpi(cfg->left_cpi);
    cfg->right_cpi                    = ergokeeb_clamp_cpi(cfg->right_cpi);
    cfg->snipe_cpi                    = ergokeeb_clamp_u16(ergokeeb_clamp_cpi(cfg->snipe_cpi), 100, 4000);
    cfg->cpi_step                     = ergokeeb_clamp_u16(ergokeeb_clamp_cpi(cfg->cpi_step), 50, 1000);
    cfg->left_divisor_v               = ergokeeb_clamp_u8(cfg->left_divisor_v, 1, 128);
    cfg->left_divisor_h               = ergokeeb_clamp_u8(cfg->left_divisor_h, 1, 128);
    cfg->left_flags                   &= 0x0F;
    cfg->right_divisor_v              = ergokeeb_clamp_u8(cfg->right_divisor_v, 1, 128);
    cfg->right_divisor_h              = ergokeeb_clamp_u8(cfg->right_divisor_h, 1, 128);
    cfg->right_flags                  &= 0x0F;
    cfg->auto_mouse_flags             &= 0x07;
    cfg->auto_mouse_layer             = ergokeeb_clamp_u8(cfg->auto_mouse_layer, 0, ERGOKEEB_MAX_LAYERS - 1);
    cfg->auto_mouse_timeout_ms        = ergokeeb_clamp_u16(cfg->auto_mouse_timeout_ms, 100, 5000);
    cfg->auto_mouse_threshold         = ergokeeb_clamp_u8(cfg->auto_mouse_threshold, 1, 100);
    for (uint8_t i = 0; i < ERGOKEEB_MAX_LAYERS; i++) {
        cfg->left_layer_modes[i]  = ergokeeb_sanitize_layer_mode(cfg->left_layer_modes[i]);
        cfg->right_layer_modes[i] = ergokeeb_sanitize_layer_mode(cfg->right_layer_modes[i]);
    }
    cfg->trackpad_flags &= ERGOKEEB_TPFLAG_MASK;
}

static inline void ergokeeb_pack_runtime_to_eeprom(const ergokeeb_webhid_ctx_t *ctx, ergokeeb_eeprom_config_t *out) {
    memset(out, 0, sizeof(*out));
    out->magic                        = ERGOKEEB_EEPROM_MAGIC;
    out->version                      = ERGOKEEB_EEPROM_VERSION;
    out->left_default_mode            = (uint8_t)ctx->tb_state->left.base_mode;
    out->left_layer_overrides_enable  = ctx->left_cfg->layer_overrides_enable ? 1 : 0;
    out->right_default_mode           = (uint8_t)ctx->tb_state->right.base_mode;
    out->right_layer_overrides_enable = ctx->right_cfg->layer_overrides_enable ? 1 : 0;
    out->left_cpi                     = ctx->tb_state->left_cpi;
    out->right_cpi                    = ctx->tb_state->right_cpi;
    out->snipe_cpi                    = ctx->tb_state->snipe_cpi;
    out->cpi_step                     = ctx->tb_state->cpi_step;
    out->left_divisor_v               = (uint8_t)ergokeeb_clamp_i16((int32_t)(ctx->left_cfg->divisor_v + 0.5f), 1, 128);
    out->left_divisor_h               = (uint8_t)ergokeeb_clamp_i16((int32_t)(ctx->left_cfg->divisor_h + 0.5f), 1, 128);
    out->left_flags                   = (uint8_t)((ctx->left_cfg->invert_v ? ERGOKEEB_SFLAG_INVERT_V : 0) |
                                (ctx->left_cfg->invert_h ? ERGOKEEB_SFLAG_INVERT_H : 0) |
                                (ctx->left_cfg->horizontal_enable ? ERGOKEEB_SFLAG_HORIZ_ENABLE : 0) |
                                (ctx->left_cfg->axis_lock ? ERGOKEEB_SFLAG_AXIS_LOCK : 0));
    out->right_divisor_v              = (uint8_t)ergokeeb_clamp_i16((int32_t)(ctx->right_cfg->divisor_v + 0.5f), 1, 128);
    out->right_divisor_h              = (uint8_t)ergokeeb_clamp_i16((int32_t)(ctx->right_cfg->divisor_h + 0.5f), 1, 128);
    out->right_flags                  = (uint8_t)((ctx->right_cfg->invert_v ? ERGOKEEB_SFLAG_INVERT_V : 0) |
                                 (ctx->right_cfg->invert_h ? ERGOKEEB_SFLAG_INVERT_H : 0) |
                                 (ctx->right_cfg->horizontal_enable ? ERGOKEEB_SFLAG_HORIZ_ENABLE : 0) |
                                 (ctx->right_cfg->axis_lock ? ERGOKEEB_SFLAG_AXIS_LOCK : 0));
    out->auto_mouse_flags             = (uint8_t)(((*ctx->am_enabled) ? ERGOKEEB_AMFLAG_ENABLED : 0) |
                                      ((*ctx->scroll_triggers_am) ? ERGOKEEB_AMFLAG_SCROLL_TRIG : 0) |
                                      ((ctx->am_toggle_combo_enabled && *ctx->am_toggle_combo_enabled) ? ERGOKEEB_AMFLAG_TOGGLE_COMBO : 0));
    out->auto_mouse_layer             = *ctx->am_layer;
    out->auto_mouse_timeout_ms        = *ctx->am_timeout_ms;
    out->auto_mouse_threshold         = *ctx->am_threshold;
    memcpy(out->left_layer_modes, ctx->left_cfg->layer_modes, ERGOKEEB_MAX_LAYERS);
    memcpy(out->right_layer_modes, ctx->right_cfg->layer_modes, ERGOKEEB_MAX_LAYERS);
    out->am_toggle_key1               = ctx->am_toggle_key1 ? *ctx->am_toggle_key1 : ERGOKEEB_PACK_KEYPOS(4, 6);
    out->am_toggle_key2               = ctx->am_toggle_key2 ? *ctx->am_toggle_key2 : ERGOKEEB_PACK_KEYPOS(4, 4);
    out->trackpad_flags               = ctx->trackpad_flags ? (*ctx->trackpad_flags | ERGOKEEB_TPFLAG_VALID) : 0;
}

static inline void ergokeeb_apply_eeprom_to_runtime(const ergokeeb_eeprom_config_t *in, const ergokeeb_webhid_ctx_t *ctx) {
    ergokeeb_eeprom_config_t cfg = *in;
    ergokeeb_sanitize_eeprom_config(&cfg);

    ctx->tb_state->left.base_mode             = (ergokeeb_tb_mode_t)cfg.left_default_mode;
    ctx->tb_state->right.base_mode            = (ergokeeb_tb_mode_t)cfg.right_default_mode;
    ctx->tb_state->left_cpi                   = cfg.left_cpi;
    ctx->tb_state->right_cpi                  = cfg.right_cpi;
    ctx->tb_state->snipe_cpi                  = cfg.snipe_cpi;
    ctx->tb_state->cpi_step                   = cfg.cpi_step;
    ergokeeb_side_reset_accum(&ctx->tb_state->left);
    ergokeeb_side_reset_accum(&ctx->tb_state->right);

    ctx->left_cfg->layer_overrides_enable     = (cfg.left_layer_overrides_enable != 0);
    ctx->left_cfg->divisor_v                  = (float)cfg.left_divisor_v;
    ctx->left_cfg->divisor_h                  = (float)cfg.left_divisor_h;
    ctx->left_cfg->invert_v                   = (cfg.left_flags & ERGOKEEB_SFLAG_INVERT_V) != 0;
    ctx->left_cfg->invert_h                   = (cfg.left_flags & ERGOKEEB_SFLAG_INVERT_H) != 0;
    ctx->left_cfg->horizontal_enable          = (cfg.left_flags & ERGOKEEB_SFLAG_HORIZ_ENABLE) != 0;
    ctx->left_cfg->axis_lock                  = (cfg.left_flags & ERGOKEEB_SFLAG_AXIS_LOCK) != 0;
    memcpy(ctx->left_cfg->layer_modes, cfg.left_layer_modes, ERGOKEEB_MAX_LAYERS);

    ctx->right_cfg->layer_overrides_enable    = (cfg.right_layer_overrides_enable != 0);
    ctx->right_cfg->divisor_v                 = (float)cfg.right_divisor_v;
    ctx->right_cfg->divisor_h                 = (float)cfg.right_divisor_h;
    ctx->right_cfg->invert_v                  = (cfg.right_flags & ERGOKEEB_SFLAG_INVERT_V) != 0;
    ctx->right_cfg->invert_h                  = (cfg.right_flags & ERGOKEEB_SFLAG_INVERT_H) != 0;
    ctx->right_cfg->horizontal_enable         = (cfg.right_flags & ERGOKEEB_SFLAG_HORIZ_ENABLE) != 0;
    ctx->right_cfg->axis_lock                 = (cfg.right_flags & ERGOKEEB_SFLAG_AXIS_LOCK) != 0;
    memcpy(ctx->right_cfg->layer_modes, cfg.right_layer_modes, ERGOKEEB_MAX_LAYERS);

    *ctx->am_enabled                          = (cfg.auto_mouse_flags & ERGOKEEB_AMFLAG_ENABLED) != 0;
    *ctx->scroll_triggers_am                  = (cfg.auto_mouse_flags & ERGOKEEB_AMFLAG_SCROLL_TRIG) != 0;
    if (ctx->am_toggle_combo_enabled) {
        *ctx->am_toggle_combo_enabled = (cfg.auto_mouse_flags & ERGOKEEB_AMFLAG_TOGGLE_COMBO) != 0;
    }
    if (ctx->am_toggle_key1 && ctx->am_toggle_key2 &&
        ((cfg.auto_mouse_flags & ERGOKEEB_AMFLAG_TOGGLE_COMBO) != 0 || cfg.am_toggle_key1 != 0 || cfg.am_toggle_key2 != 0)) {
        *ctx->am_toggle_key1 = cfg.am_toggle_key1;
        *ctx->am_toggle_key2 = cfg.am_toggle_key2;
    }
    if (ctx->trackpad_flags && (cfg.trackpad_flags & ERGOKEEB_TPFLAG_VALID) != 0) {
        *ctx->trackpad_flags = (cfg.trackpad_flags & ERGOKEEB_TPFLAG_MASK);
    }
    *ctx->am_layer                            = cfg.auto_mouse_layer;
    *ctx->am_timeout_ms                       = cfg.auto_mouse_timeout_ms;
    *ctx->am_threshold                        = cfg.auto_mouse_threshold;

    if (ctx->apply_hardware) {
        ctx->apply_hardware();
    }
}

/**
 * Handle an incoming 32-byte ErgoKeeb WebHID command in place.
 * Returns true if the packet was handled (data[0] == ERGOKEEB_HID_CMD_ID).
 */
static inline bool ergokeeb_webhid_handle_packet(uint8_t *data, uint8_t length, const ergokeeb_webhid_ctx_t *ctx) {
    if (length < 32 || data[0] != ERGOKEEB_HID_CMD_ID) {
        return false;
    }

    uint8_t subcmd = data[1];
    ergokeeb_eeprom_config_t cfg;

    switch (subcmd) {
        case EK_HID_GET_INFO: {
            uint8_t active_layer = ctx->get_active_layer ? ctx->get_active_layer() : 0;
            uint8_t l_eff        = (uint8_t)ergokeeb_get_effective_mode(&ctx->tb_state->left, ctx->left_cfg, active_layer);
            uint8_t r_eff        = (uint8_t)ergokeeb_get_effective_mode(&ctx->tb_state->right, ctx->right_cfg, active_layer);
            memset(&data[2], 0, 30);
            data[2]  = EK_HID_OK;
            data[3]  = ERGOKEEB_HID_PROTOCOL_VERSION;
            data[4]  = ctx->capabilities ? ctx->capabilities : (uint8_t)(ERGOKEEB_CAP_DUAL_TRACKBALL | ERGOKEEB_CAP_AUTO_MOUSE | ERGOKEEB_CAP_PER_LAYER_4MODE | ERGOKEEB_CAP_EEPROM_PERSIST | ERGOKEEB_CAP_LEFT_TRACKBALL | ERGOKEEB_CAP_RIGHT_TRACKBALL);
            data[5]  = ctx->layer_count;
            data[6]  = active_layer;
            data[7]  = l_eff;
            data[8]  = r_eff;
            data[9]  = ctx->tb_state->snipe_active ? 1 : 0;
            data[10] = (*ctx->am_enabled) ? 1 : 0;
            ergokeeb_write_u16_le(&data[11], ctx->tb_state->left_cpi);
            ergokeeb_write_u16_le(&data[13], ctx->tb_state->right_cpi);
            if (ctx->model_name) {
                for (uint8_t i = 0; i < 16 && ctx->model_name[i] != '\0'; i++) {
                    data[15 + i] = (uint8_t)ctx->model_name[i];
                }
            }
            data[31] = ctx->capabilities_ext;
            return true;
        }

        case EK_HID_GET_CORE_CONFIG: {
            ergokeeb_pack_runtime_to_eeprom(ctx, &cfg);
            memset(&data[2], 0, 30);
            data[2]  = EK_HID_OK;
            data[3]  = cfg.left_default_mode;
            data[4]  = cfg.left_layer_overrides_enable;
            data[5]  = cfg.right_default_mode;
            data[6]  = cfg.right_layer_overrides_enable;
            ergokeeb_write_u16_le(&data[7], cfg.left_cpi);
            ergokeeb_write_u16_le(&data[9], cfg.right_cpi);
            ergokeeb_write_u16_le(&data[11], cfg.snipe_cpi);
            ergokeeb_write_u16_le(&data[13], cfg.cpi_step);
            data[15] = cfg.left_divisor_v;
            data[16] = cfg.left_divisor_h;
            data[17] = cfg.left_flags;
            data[18] = cfg.right_divisor_v;
            data[19] = cfg.right_divisor_h;
            data[20] = cfg.right_flags;
            data[21] = cfg.auto_mouse_flags;
            data[22] = cfg.auto_mouse_layer;
            ergokeeb_write_u16_le(&data[23], cfg.auto_mouse_timeout_ms);
            data[25] = cfg.auto_mouse_threshold;
            data[27] = cfg.am_toggle_key1;
            data[28] = cfg.am_toggle_key2;
            data[29] = cfg.trackpad_flags;
            return true;
        }

        case EK_HID_SET_CORE_CONFIG: {
            ergokeeb_pack_runtime_to_eeprom(ctx, &cfg);
            cfg.left_default_mode            = data[3];
            cfg.left_layer_overrides_enable  = data[4];
            cfg.right_default_mode           = data[5];
            cfg.right_layer_overrides_enable = data[6];
            cfg.left_cpi                     = ergokeeb_read_u16_le(&data[7]);
            cfg.right_cpi                    = ergokeeb_read_u16_le(&data[9]);
            cfg.snipe_cpi                    = ergokeeb_read_u16_le(&data[11]);
            cfg.cpi_step                     = ergokeeb_read_u16_le(&data[13]);
            cfg.left_divisor_v               = data[15];
            cfg.left_divisor_h               = data[16];
            cfg.left_flags                   = data[17];
            cfg.right_divisor_v              = data[18];
            cfg.right_divisor_h              = data[19];
            cfg.right_flags                  = data[20];
            cfg.auto_mouse_flags             = data[21];
            cfg.auto_mouse_layer             = data[22];
            cfg.auto_mouse_timeout_ms        = ergokeeb_read_u16_le(&data[23]);
            cfg.auto_mouse_threshold         = data[25];
            if ((data[21] & ERGOKEEB_AMFLAG_TOGGLE_COMBO) != 0 || data[27] != 0 || data[28] != 0) {
                cfg.am_toggle_key1 = data[27];
                cfg.am_toggle_key2 = data[28];
            }
            if ((data[29] & ERGOKEEB_TPFLAG_VALID) != 0) {
                cfg.trackpad_flags = (data[29] & ERGOKEEB_TPFLAG_MASK);
            }
            bool save_now                    = (data[26] != 0);

            ergokeeb_sanitize_eeprom_config(&cfg);
            ergokeeb_apply_eeprom_to_runtime(&cfg, ctx);
            if (save_now && ctx->save_eeprom) {
                ctx->save_eeprom(&cfg);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_GET_LAYER_MODES: {
            uint8_t side = data[2];
            if (side > 1) {
                data[2] = EK_HID_ERR_PARAM;
                return true;
            }
            const uint8_t *src = (side == 0) ? ctx->left_cfg->layer_modes : ctx->right_cfg->layer_modes;
            memset(&data[2], 0, 30);
            data[2] = EK_HID_OK;
            data[3] = side;
            memcpy(&data[4], src, ERGOKEEB_MAX_LAYERS);
            return true;
        }

        case EK_HID_SET_LAYER_MODES: {
            uint8_t side     = data[2];
            bool    save_now = (data[3] != 0);
            if (side > 1) {
                data[2] = EK_HID_ERR_PARAM;
                return true;
            }
            ergokeeb_pack_runtime_to_eeprom(ctx, &cfg);
            uint8_t *dst = (side == 0) ? cfg.left_layer_modes : cfg.right_layer_modes;
            for (uint8_t i = 0; i < ERGOKEEB_MAX_LAYERS; i++) {
                dst[i] = ergokeeb_sanitize_layer_mode(data[4 + i]);
            }
            ergokeeb_apply_eeprom_to_runtime(&cfg, ctx);
            if (save_now && ctx->save_eeprom) {
                ctx->save_eeprom(&cfg);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_SAVE_EEPROM: {
            ergokeeb_pack_runtime_to_eeprom(ctx, &cfg);
            ergokeeb_sanitize_eeprom_config(&cfg);
            if (ctx->save_eeprom) {
                ctx->save_eeprom(&cfg);
            }
            if (ctx->layer_rgb && ctx->save_layer_rgb_eeprom) {
                ctx->save_layer_rgb_eeprom(ctx->layer_rgb);
            }
            if (ctx->layer_cpi && ctx->save_layer_cpi_eeprom) {
                ctx->save_layer_cpi_eeprom(ctx->layer_cpi);
            }
            if (ctx->cad_cfg && ctx->save_cad_eeprom) {
                ctx->save_cad_eeprom(ctx->cad_cfg);
            }
            if (ctx->orient_cfg && ctx->save_orient_eeprom) {
                ctx->save_orient_eeprom(ctx->orient_cfg);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_RESET_DEFAULTS: {
            if (ctx->load_defaults) {
                ctx->load_defaults(&cfg);
                ergokeeb_sanitize_eeprom_config(&cfg);
                ergokeeb_apply_eeprom_to_runtime(&cfg, ctx);
                if (ctx->save_eeprom) {
                    ctx->save_eeprom(&cfg);
                }
            }
            if (ctx->layer_rgb && ctx->load_layer_rgb_defaults) {
                ctx->load_layer_rgb_defaults(ctx->layer_rgb);
                if (ctx->apply_layer_rgb) {
                    ctx->apply_layer_rgb();
                }
                if (ctx->save_layer_rgb_eeprom) {
                    ctx->save_layer_rgb_eeprom(ctx->layer_rgb);
                }
            }
            if (ctx->layer_cpi && ctx->load_layer_cpi_defaults) {
                ctx->load_layer_cpi_defaults(ctx->layer_cpi);
                if (ctx->apply_hardware) {
                    ctx->apply_hardware();
                }
                if (ctx->save_layer_cpi_eeprom) {
                    ctx->save_layer_cpi_eeprom(ctx->layer_cpi);
                }
            }
            if (ctx->cad_cfg && ctx->load_cad_defaults) {
                ctx->load_cad_defaults(ctx->cad_cfg);
                if (ctx->save_cad_eeprom) {
                    ctx->save_cad_eeprom(ctx->cad_cfg);
                }
            }
            if (ctx->orient_cfg && ctx->load_orient_defaults) {
                ctx->load_orient_defaults(ctx->orient_cfg);
                if (ctx->save_orient_eeprom) {
                    ctx->save_orient_eeprom(ctx->orient_cfg);
                }
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_GET_LAYER_RGB: {
            if (!ctx->layer_rgb) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            memset(&data[2], 0, 30);
            data[2] = EK_HID_OK;
            data[3] = ctx->layer_rgb->flags;
            data[4] = ctx->layer_rgb->active_mask;
            memcpy(&data[5], ctx->layer_rgb->hsv, ERGOKEEB_LAYER_RGB_MAX_LAYERS * 3);
            return true;
        }

        case EK_HID_SET_LAYER_RGB: {
            if (!ctx->layer_rgb) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            bool save_now              = (data[2] != 0);
            ctx->layer_rgb->magic       = ERGOKEEB_LAYER_RGB_MAGIC;
            ctx->layer_rgb->flags       = (uint8_t)((data[3] & ERGOKEEB_LRGB_FLAGS_MASK) | ERGOKEEB_LRGB_VALID);
            ctx->layer_rgb->active_mask = data[4];
            memcpy(ctx->layer_rgb->hsv, &data[5], ERGOKEEB_LAYER_RGB_MAX_LAYERS * 3);
            if (ctx->apply_layer_rgb) {
                ctx->apply_layer_rgb();
            }
            if (save_now && ctx->save_layer_rgb_eeprom) {
                ctx->save_layer_rgb_eeprom(ctx->layer_rgb);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_GET_LAYER_CPI: {
            if (!ctx->layer_cpi) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            memset(&data[2], 0, 30);
            data[2] = EK_HID_OK;
            data[3] = ctx->layer_cpi->flags;
            memcpy(&data[4], ctx->layer_cpi->left_cpi_div50, ERGOKEEB_LAYER_CPI_MAX_LAYERS);
            memcpy(&data[12], ctx->layer_cpi->right_cpi_div50, ERGOKEEB_LAYER_CPI_MAX_LAYERS);
            return true;
        }

        case EK_HID_SET_LAYER_CPI: {
            if (!ctx->layer_cpi) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            bool save_now         = (data[2] != 0);
            ctx->layer_cpi->magic = ERGOKEEB_LAYER_CPI_MAGIC;
            ctx->layer_cpi->flags = (uint8_t)((data[3] & ERGOKEEB_LCPI_FLAGS_MASK) | ERGOKEEB_LCPI_VALID);
            for (uint8_t i = 0; i < ERGOKEEB_LAYER_CPI_MAX_LAYERS; i++) {
                ctx->layer_cpi->left_cpi_div50[i]  = data[4 + i];
                ctx->layer_cpi->right_cpi_div50[i] = data[12 + i];
            }
            if (ctx->apply_hardware) {
                ctx->apply_hardware();
            }
            if (save_now && ctx->save_layer_cpi_eeprom) {
                ctx->save_layer_cpi_eeprom(ctx->layer_cpi);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_GET_CAD_CONFIG: {
            if (!ctx->cad_cfg) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            memset(&data[2], 0, 30);
            data[2] = EK_HID_OK;
            data[3] = ctx->cad_cfg->profile;
            data[4] = ctx->cad_cfg->flags;
            ergokeeb_write_u16_le(&data[5], ctx->cad_cfg->release_ms);
            return true;
        }

        case EK_HID_SET_CAD_CONFIG: {
            if (!ctx->cad_cfg) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            bool save_now            = (data[2] != 0);
            ctx->cad_cfg->magic      = ERGOKEEB_CAD_MAGIC;
            ctx->cad_cfg->profile    = ergokeeb_clamp_u8(data[3], 0, ERGOKEEB_CAD_PROFILE_MAX);
            ctx->cad_cfg->flags      = (uint8_t)((data[4] & ERGOKEEB_CADFLAG_MASK) | ERGOKEEB_CADFLAG_VALID);
            ctx->cad_cfg->release_ms = ergokeeb_clamp_u16(ergokeeb_read_u16_le(&data[5]), 40, 1000);
            if (save_now && ctx->save_cad_eeprom) {
                ctx->save_cad_eeprom(ctx->cad_cfg);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_GET_ORIENT: {
            if (!ctx->orient_cfg) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            memset(&data[2], 0, 30);
            data[2] = EK_HID_OK;
            data[3] = ctx->orient_cfg->left_orient;
            data[4] = ctx->orient_cfg->right_orient;
            return true;
        }

        case EK_HID_SET_ORIENT: {
            if (!ctx->orient_cfg) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            bool save_now                 = (data[2] != 0);
            ctx->orient_cfg->magic        = ERGOKEEB_ORIENT_MAGIC;
            ctx->orient_cfg->left_orient  = (uint8_t)((data[3] & 0x0FU) | ERGOKEEB_ORIENT_VALID);
            ctx->orient_cfg->right_orient = (uint8_t)((data[4] & 0x0FU) | ERGOKEEB_ORIENT_VALID);
            if (save_now && ctx->save_orient_eeprom) {
                ctx->save_orient_eeprom(ctx->orient_cfg);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_SET_DISPLAY_CFG: {
            if (!ctx->live_oled) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            ergokeeb_live_oled_state_t *lo = ctx->live_oled;
            uint8_t flags                  = data[2];
            lo->enabled                    = (flags & 0x01U) != 0;
            lo->play_mode                  = (uint8_t)((flags >> 1) & 0x03U);
            if (lo->play_mode > 2) lo->play_mode = 0;
            lo->side = (uint8_t)((flags >> 3) & 0x03U);
            if (lo->side > 2) lo->side = 0;
            lo->item_count = ergokeeb_clamp_u8(data[3], 0, ERGOKEEB_LIVE_OLED_MAX_ITEMS);
            lo->active_item = (lo->item_count > 0) ? ergokeeb_clamp_u8(data[4], 0, (uint8_t)(lo->item_count - 1)) : 0;
            lo->fallback_item = (int8_t)data[5];
            if (lo->fallback_item < -1 || lo->fallback_item >= (int8_t)lo->item_count) {
                lo->fallback_item = -1;
            }
            lo->slide_ms = ergokeeb_clamp_u16(ergokeeb_read_u16_le(&data[6]), 500, 60000);
            for (uint8_t i = 0; i < ERGOKEEB_LIVE_OLED_LAYER_SLOTS; i++) {
                int8_t mv = (int8_t)data[8 + i];
                lo->layer_map[i] = (mv >= 0 && mv < (int8_t)lo->item_count) ? mv : -1;
            }
            for (uint8_t i = 0; i < ERGOKEEB_LIVE_OLED_MAX_ITEMS; i++) {
                uint8_t s = data[16 + i];
                uint8_t f = data[24 + i];
                if (s >= ERGOKEEB_LIVE_OLED_MAX_FRAMES) s = 0;
                if (f == 0) f = 1;
                if ((uint16_t)s + (uint16_t)f > ERGOKEEB_LIVE_OLED_MAX_FRAMES) {
                    f = (uint8_t)(ERGOKEEB_LIVE_OLED_MAX_FRAMES - s);
                }
                lo->item_start[i]  = s;
                lo->item_frames[i] = f;
            }
            if (lo->item_count == 0) lo->enabled = false;
            lo->revision++;
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_WRITE_DISPLAY_CHUNK: {
            if (!ctx->live_oled) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            uint8_t  frame_idx = data[2];
            uint8_t  chunk_idx = data[3];
            uint16_t delay_ms  = ergokeeb_read_u16_le(&data[4]);
            if (frame_idx >= ERGOKEEB_LIVE_OLED_MAX_FRAMES) {
                data[2] = EK_HID_ERR_PARAM;
                return true;
            }
            uint16_t offset = (uint16_t)chunk_idx * ERGOKEEB_LIVE_OLED_CHUNK_BYTES;
            if (offset >= ERGOKEEB_LIVE_OLED_FRAME_BYTES) {
                data[2] = EK_HID_ERR_PARAM;
                return true;
            }
            uint16_t copy_len = ERGOKEEB_LIVE_OLED_CHUNK_BYTES;
            if (offset + copy_len > ERGOKEEB_LIVE_OLED_FRAME_BYTES) {
                copy_len = (uint16_t)(ERGOKEEB_LIVE_OLED_FRAME_BYTES - offset);
            }
            memcpy(&ctx->live_oled->frames[frame_idx][offset], &data[6], copy_len);
            if (chunk_idx == 0) {
                ctx->live_oled->frame_delays[frame_idx] = ergokeeb_clamp_u16(delay_ms ? delay_ms : 100, 30, 5000);
            }
            data[2] = EK_HID_OK;
            return true;
        }

        case EK_HID_CLEAR_DISPLAY_MEDIA: {
            if (!ctx->live_oled) {
                data[2] = EK_HID_ERR_SUBCMD;
                return true;
            }
            ctx->live_oled->enabled    = false;
            ctx->live_oled->item_count = 0;
            ctx->live_oled->revision++;
            data[2] = EK_HID_OK;
            return true;
        }

        default:
            data[2] = EK_HID_ERR_SUBCMD;
            return true;
    }
}
#endif // ERGOKEEB_WEBHID_H
