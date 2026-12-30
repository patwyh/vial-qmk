// Copyright 2026 ErgoKeeb
// SPDX-License-Identifier: GPL-2.0-or-later

#pragma once

#include <stdbool.h>
#include <stdint.h>
#include "report.h"
#include "action.h"

void           ergokeeb_tb_runtime_init_eeprom(void);
void           ergokeeb_tb_runtime_post_init(void);
report_mouse_t ergokeeb_tb_runtime_task_single(report_mouse_t mouse_report);
report_mouse_t ergokeeb_tb_runtime_task_combined(report_mouse_t left_report, report_mouse_t right_report);
bool           ergokeeb_tb_runtime_process_record(uint16_t keycode, keyrecord_t *record);
bool           ergokeeb_tb_runtime_hid(uint8_t *data, uint8_t length);
void           ergokeeb_tb_runtime_layer_state(layer_state_t state);
bool           ergokeeb_live_oled_render_active(uint8_t active_layer);
