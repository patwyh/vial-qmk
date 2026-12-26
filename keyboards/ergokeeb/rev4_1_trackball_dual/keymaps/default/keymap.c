#include QMK_KEYBOARD_H

#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>

#include "trackball_scroll.h"
#include "ergokeeb_display_generated.h"
#include "ergokeeb_custom_features.h"

/* Fallback defaults if not provided by ergokeeb_generated_config.h */
#ifndef ERGOKEEB_LEFT_SCROLL_DEFAULT
#    define ERGOKEEB_LEFT_SCROLL_DEFAULT 1
#endif
#ifndef ERGOKEEB_LEFT_SCROLL_LAYER_ENABLE
#    define ERGOKEEB_LEFT_SCROLL_LAYER_ENABLE 0
#endif
#ifndef ERGOKEEB_LEFT_SCROLL_LAYER_MASK
#    define ERGOKEEB_LEFT_SCROLL_LAYER_MASK 0x0000
#endif
#ifndef ERGOKEEB_LEFT_SCROLL_LAYER_ACTION
#    define ERGOKEEB_LEFT_SCROLL_LAYER_ACTION ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_DEFAULT
#    define ERGOKEEB_RIGHT_SCROLL_DEFAULT 0
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_LAYER_ENABLE
#    define ERGOKEEB_RIGHT_SCROLL_LAYER_ENABLE 0
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_LAYER_MASK
#    define ERGOKEEB_RIGHT_SCROLL_LAYER_MASK 0x0000
#endif
#ifndef ERGOKEEB_RIGHT_SCROLL_LAYER_ACTION
#    define ERGOKEEB_RIGHT_SCROLL_LAYER_ACTION ERGOKEEB_LAYER_SCROLL_FORCE_SCROLL
#endif
#ifndef ERGOKEEB_LEFT_CPI
#    define ERGOKEEB_LEFT_CPI 800
#endif
#ifndef ERGOKEEB_RIGHT_CPI
#    define ERGOKEEB_RIGHT_CPI 1000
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

enum custom_layers {
    _BASE  = 0,
    _NAV   = 1,
    _NUM   = 2,
    _SYM   = 3,
    _MOUSE = 4,
    _EXTRA = 5,
};

enum custom_keycodes {
    AM_TOGGLE = QK_KB_0,
    SCROLL_TOGGLE,
    SNIPE_MODE,
    CPI_UP,
    CPI_DOWN,
    SCROLL_TOGGLE_R,
};

// Thumb cluster layer-taps
#define NAV_SPC LT(_NAV, KC_SPC)
#define NUM_ENT LT(_NUM, KC_ENT)
#define SYM_BSP LT(_SYM, KC_BSPC)
#define MSE_TAB LT(_MOUSE, KC_TAB)
#define EXT_ESC LT(_EXTRA, KC_ESC)

// Home row mods
#define GUI_A   LGUI_T(KC_A)
#define ALT_S   LALT_T(KC_S)
#define CTL_D   LCTL_T(KC_D)
#define SFT_F   LSFT_T(KC_F)

#define SFT_J   RSFT_T(KC_J)
#define CTL_K   RCTL_T(KC_K)
#define ALT_L   RALT_T(KC_L)
#define GUI_SCL RGUI_T(KC_SCLN)

const uint16_t PROGMEM keymaps[][MATRIX_ROWS][MATRIX_COLS] = {
    /* 0 BASE (QWERTY + home row mods + Undo/Cut/Copy/Paste on bottom row) */
    [_BASE] = LAYOUT_split_3x6_3(
        KC_CAPS,     KC_Q,         KC_W,         KC_E,         KC_R,                    KC_T,   KC_Y,   KC_U,   KC_I,   KC_O,   KC_P,   KC_PSCR,
        KC_LCTL,     GUI_A,        ALT_S,        CTL_D,        SFT_F,                   KC_G,   KC_H,   SFT_J,  CTL_K,  ALT_L,  GUI_SCL, KC_DEL,
        KC_LSFT,     LCTL(KC_Z),   LCTL(KC_X),   LCTL(KC_C),   LCTL(KC_V),   KC_B,      KC_N,   KC_M,   KC_COMM, KC_DOT, KC_SLSH, KC_ESC,
                                    KC_RCTL, MSE_TAB, NAV_SPC,                          NUM_ENT, SYM_BSP, EXT_ESC
    ),

    /* 1 NAV (navigation + editing) */
    [_NAV] = LAYOUT_split_3x6_3(
        XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX,                       KC_PGUP, KC_HOME, KC_UP,   KC_END,  XXXXXXX, XXXXXXX,
        XXXXXXX, KC_LGUI, KC_LALT, KC_LCTL, KC_LSFT, XXXXXXX,                       KC_PGDN, KC_LEFT, KC_DOWN, KC_RGHT, XXXXXXX, XXXXXXX,
        XXXXXXX, LCTL(KC_Z), LCTL(KC_X), LCTL(KC_C), LCTL(KC_V), XXXXXXX,           XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX,
                                      _______, _______, _______,                     _______, _______, _______
    ),

    /* 2 NUM (numpad) */
    [_NUM] = LAYOUT_split_3x6_3(
        XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX,                       KC_PSLS, KC_7,    KC_8,   KC_9,   KC_PMNS, XXXXXXX,
        XXXXXXX, KC_LGUI, KC_LALT, KC_LCTL, KC_LSFT, XXXXXXX,                       KC_PAST, KC_4,    KC_5,   KC_6,   KC_PPLS, XXXXXXX,
        XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX,                       KC_0,    KC_1,    KC_2,    KC_3,   KC_EQL, KC_DOT,
                                     _______, _______, _______,                     _______, _______, _______
    ),

    /* 3 SYM (symbols) */
    [_SYM] = LAYOUT_split_3x6_3(
        XXXXXXX, KC_EXLM, KC_AT,   KC_HASH, KC_DLR,  KC_PERC,                       KC_CIRC, KC_AMPR, KC_ASTR, KC_LPRN, KC_RPRN, XXXXXXX,
        XXXXXXX, KC_BSLS, KC_PIPE, KC_MINS, KC_UNDS, XXXXXXX,                       XXXXXXX, KC_EQL,  KC_PPLS, KC_LCBR, KC_RCBR, XXXXXXX,
        XXXXXXX, KC_GRV,  KC_TILD, XXXXXXX, XXXXXXX, XXXXXXX,                       XXXXXXX, XXXXXXX, XXXXXXX, KC_LBRC, KC_RBRC, XXXXXXX,
                                     _______, _______, _______,                     _______, _______, _______
    ),

    /* 4 MOUSE (trackball + mouse clicks + scroll/snipe controls) */
    [_MOUSE] = LAYOUT_split_3x6_3(
        XXXXXXX, XXXXXXX,       SNIPE_MODE,    SCROLL_TOGGLE, AM_TOGGLE,     KC_MS_WH_UP,     SCROLL_TOGGLE_R, KC_MS_WH_UP, KC_MS_UP,   KC_MS_WH_DOWN, CPI_UP,   XXXXXXX,
        XXXXXXX, KC_MS_BTN4,    KC_MS_BTN3,    KC_MS_BTN2,    KC_MS_BTN1,    KC_MS_WH_DOWN,   XXXXXXX,         KC_MS_LEFT,  KC_MS_DOWN, KC_MS_RIGHT,   CPI_DOWN, XXXXXXX,
        XXXXXXX, KC_LSFT,       KC_LCTL,       KC_LALT,       KC_LGUI,       XXXXXXX,         XXXXXXX,         XXXXXXX,     XXXXXXX,    XXXXXXX,       XXXXXXX,  XXXXXXX,
                                               _______,       _______,       _______,         _______,         _______,     _______
    ),

    /* 5 EXTRA (extra functions) */
    [_EXTRA] = LAYOUT_split_3x6_3(
        XXXXXXX, KC_F1,   KC_F2,   KC_F3,   KC_F4,   KC_F5,                             KC_F6,   KC_F7,   KC_F8,   KC_F9,   KC_F10,  XXXXXXX,
        XXXXXXX, KC_F11,  KC_F12,  XXXXXXX, XXXXXXX, XXXXXXX,                           KC_VOLU, KC_MUTE, KC_VOLD, XXXXXXX, XXXXXXX, XXXXXXX,
        XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX, XXXXXXX,                           KC_MPRV, KC_MPLY, KC_MNXT, XXXXXXX, QK_BOOT, XXXXXXX,
                                     _______, _______, _______,                         _______, _______, _______
    )
};

#ifdef POINTING_DEVICE_ENABLE

static const ergokeeb_side_scroll_config_t g_left_scroll_config = {
    .divisor_h         = (float)ERGOKEEB_SCROLL_DIVISOR_H,
    .divisor_v         = (float)ERGOKEEB_SCROLL_DIVISOR_V,
    .invert_h          = (ERGOKEEB_SCROLL_INVERT_H != 0),
    .invert_v          = (ERGOKEEB_SCROLL_INVERT_V != 0),
    .horizontal_enable = (ERGOKEEB_SCROLL_HORIZONTAL_ENABLE != 0),
    .axis_lock         = (ERGOKEEB_SCROLL_AXIS_LOCK != 0),
    .layer_rule_enable = (ERGOKEEB_LEFT_SCROLL_LAYER_ENABLE != 0),
    .layer_mask        = (uint16_t)(ERGOKEEB_LEFT_SCROLL_LAYER_MASK),
    .layer_action      = (ergokeeb_layer_scroll_action_t)(ERGOKEEB_LEFT_SCROLL_LAYER_ACTION),
};

static const ergokeeb_side_scroll_config_t g_right_scroll_config = {
    .divisor_h         = (float)ERGOKEEB_RIGHT_SCROLL_DIVISOR_H,
    .divisor_v         = (float)ERGOKEEB_RIGHT_SCROLL_DIVISOR_V,
    .invert_h          = (ERGOKEEB_RIGHT_SCROLL_INVERT_H != 0),
    .invert_v          = (ERGOKEEB_RIGHT_SCROLL_INVERT_V != 0),
    .horizontal_enable = (ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE != 0),
    .axis_lock         = (ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK != 0),
    .layer_rule_enable = (ERGOKEEB_RIGHT_SCROLL_LAYER_ENABLE != 0),
    .layer_mask        = (uint16_t)(ERGOKEEB_RIGHT_SCROLL_LAYER_MASK),
    .layer_action      = (ergokeeb_layer_scroll_action_t)(ERGOKEEB_RIGHT_SCROLL_LAYER_ACTION),
};

static ergokeeb_dual_trackball_state_t g_scroll_state = {
    .left = {
        .accum_x               = 0.0f,
        .accum_y               = 0.0f,
        .scroll_enabled        = (ERGOKEEB_LEFT_SCROLL_DEFAULT != 0),
        .last_effective_scroll = (ERGOKEEB_LEFT_SCROLL_DEFAULT != 0),
    },
    .right = {
        .accum_x               = 0.0f,
        .accum_y               = 0.0f,
        .scroll_enabled        = (ERGOKEEB_RIGHT_SCROLL_DEFAULT != 0),
        .last_effective_scroll = (ERGOKEEB_RIGHT_SCROLL_DEFAULT != 0),
    },
    .snipe_active = false,
    .left_cpi     = ERGOKEEB_LEFT_CPI,
    .right_cpi    = ERGOKEEB_RIGHT_CPI,
    .snipe_cpi    = ERGOKEEB_SNIPE_CPI,
    .cpi_step     = ERGOKEEB_CPI_STEP,
};

void pointing_device_init_user(void) {
#    ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
    set_auto_mouse_enable(true);
#    endif
}

void keyboard_post_init_user(void) {
#    if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
    pointing_device_set_cpi_on_side(true, g_scroll_state.left_cpi);
    pointing_device_set_cpi_on_side(false, g_scroll_state.right_cpi);
#    endif
#    ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
    set_auto_mouse_timeout(AUTO_MOUSE_TIME);
#    endif
}

#    if defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
report_mouse_t pointing_device_task_combined_user(report_mouse_t left_report, report_mouse_t right_report) {
    uint8_t active_layer = get_highest_layer(layer_state | default_layer_state);

    ergokeeb_trackball_deltas_t left_d = {
        .x       = left_report.x,
        .y       = left_report.y,
        .h       = left_report.h,
        .v       = left_report.v,
        .buttons = left_report.buttons,
    };
    ergokeeb_trackball_deltas_t right_d = {
        .x       = right_report.x,
        .y       = right_report.y,
        .h       = right_report.h,
        .v       = right_report.v,
        .buttons = right_report.buttons,
    };

    ergokeeb_process_trackball_side(&g_scroll_state.left, &g_left_scroll_config, &left_d, active_layer);
    ergokeeb_process_trackball_side(&g_scroll_state.right, &g_right_scroll_config, &right_d, active_layer);

    left_report.x  = (mouse_xy_report_t)left_d.x;
    left_report.y  = (mouse_xy_report_t)left_d.y;
    left_report.h  = (mouse_hv_report_t)left_d.h;
    left_report.v  = (mouse_hv_report_t)left_d.v;

    right_report.x = (mouse_xy_report_t)right_d.x;
    right_report.y = (mouse_xy_report_t)right_d.y;
    right_report.h = (mouse_hv_report_t)right_d.h;
    right_report.v = (mouse_hv_report_t)right_d.v;

    return pointing_device_combine_reports(left_report, right_report);
}
#    endif

#    if defined(POINTING_DEVICE_AUTO_MOUSE_ENABLE) && (ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE == 0)
bool auto_mouse_activation(report_mouse_t mouse_report) {
    // Only trigger auto-mouse layer on cursor movement or mouse button presses,
    // so scrolling with either trackball does not hijack typing keys.
    static int16_t accum_x = 0;
    static int16_t accum_y = 0;

    if (mouse_report.x == 0 && mouse_report.y == 0) {
        accum_x = 0;
        accum_y = 0;
    } else {
        accum_x += mouse_report.x;
        accum_y += mouse_report.y;
    }

    if (abs(accum_x) >= AUTO_MOUSE_THRESHOLD || abs(accum_y) >= AUTO_MOUSE_THRESHOLD || mouse_report.buttons) {
        accum_x = 0;
        accum_y = 0;
        return true;
    }
    return false;
}
#    endif

#endif // POINTING_DEVICE_ENABLE

bool process_record_user(uint16_t keycode, keyrecord_t *record) {
    switch (keycode) {
        case AM_TOGGLE:
            if (record->event.pressed) {
#ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
                set_auto_mouse_enable(!get_auto_mouse_enable());
#endif
            }
            return false;

        case SCROLL_TOGGLE:
            if (record->event.pressed) {
#ifdef POINTING_DEVICE_ENABLE
                ergokeeb_side_toggle_scroll(&g_scroll_state.left);
#endif
            }
            return false;

        case SCROLL_TOGGLE_R:
            if (record->event.pressed) {
#ifdef POINTING_DEVICE_ENABLE
                ergokeeb_side_toggle_scroll(&g_scroll_state.right);
#endif
            }
            return false;

        case SNIPE_MODE:
#if defined(POINTING_DEVICE_ENABLE) && defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
            g_scroll_state.snipe_active = record->event.pressed;
            pointing_device_set_cpi_on_side(false, g_scroll_state.snipe_active ? g_scroll_state.snipe_cpi : g_scroll_state.right_cpi);
#endif
            return false;

        case CPI_UP:
            if (record->event.pressed) {
#if defined(POINTING_DEVICE_ENABLE) && defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
                uint16_t active_cpi = ergokeeb_cpi_adjust(&g_scroll_state, (int16_t)g_scroll_state.cpi_step);
                pointing_device_set_cpi_on_side(false, active_cpi);
#endif
            }
            return false;

        case CPI_DOWN:
            if (record->event.pressed) {
#if defined(POINTING_DEVICE_ENABLE) && defined(SPLIT_POINTING_ENABLE) && defined(POINTING_DEVICE_COMBINED)
                uint16_t active_cpi = ergokeeb_cpi_adjust(&g_scroll_state, -(int16_t)g_scroll_state.cpi_step);
                pointing_device_set_cpi_on_side(false, active_cpi);
#endif
            }
            return false;
    }
    return true;
}

#if defined(OLED_ENABLE) && defined(ERGOKEEB_MANAGED_OLED)
oled_rotation_t oled_init_user(oled_rotation_t rotation) {
    return ergokeeb_oled_init(rotation);
}

bool oled_task_user(void) {
    bool left_scroll   = true;
    uint16_t right_cpi = ERGOKEEB_RIGHT_CPI;
    bool snipe_active  = false;
    bool am_on         = false;
#    ifdef POINTING_DEVICE_ENABLE
    uint8_t active_layer = get_highest_layer(layer_state | default_layer_state);
    left_scroll          = ergokeeb_is_side_scroll_active(&g_scroll_state.left, &g_left_scroll_config, active_layer);
    right_cpi            = g_scroll_state.right_cpi;
    snipe_active         = g_scroll_state.snipe_active;
#    endif
#    ifdef POINTING_DEVICE_AUTO_MOUSE_ENABLE
    am_on = get_auto_mouse_enable();
#    endif
    return ergokeeb_oled_render(left_scroll, right_cpi, snipe_active, am_on);
}
#endif
