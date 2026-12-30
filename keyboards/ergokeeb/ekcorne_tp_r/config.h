#pragma once

#define SERIAL_USART_TX_PIN GP12
#define USB_VBUS_PIN GP13

#define I2C_DRIVER I2CD1
// #define I2C1_SDA_PIN GP6
// #define I2C1_SCL_PIN GP7

/* RP2040- and hardware-specific config */
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET_TIMEOUT 500U
#define PICO_XOSC_STARTUP_DELAY_MULTIPLIER 64

// Trackpad diameter (required for scaling and calibration)
//#define CIRQUE_PINNACLE_DIAMETER_MM 35
//#define CIRQUE_PINNACLE_DIAMETER_MM 23

// Optional enhancements
//#define CIRQUE_PINNACLE_TAP_ENABLE                  // Enable single-tap for left-click
//#define CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE        // Enable secondary tap (e.g., right-click)
//#define POINTING_DEVICE_GESTURES_SCROLL_ENABLE      // Enable edge/circular scrolling
//#define POINTING_DEVICE_ROTATION_180                 // Adjust if the trackpad orientation requires rotation (common in split keyboards)

// #define SPI_SCK_PIN   GP6
// #define SPI_MOSI_PIN  GP7
// #define SPI_MISO_PIN  GP4

// // Chip Select pin for the trackpad
#define CIRQUE_PINNACLE_SPI_CS_PIN GP5
#define CIRQUE_PINNACLE_SPI_CS_PIN_RIGHT GP5

#define POINTING_DEVICE_RIGHT
#define SPLIT_POINTING_ENABLE
//#define POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE

#ifndef POINTING_DEVICE_AUTO_MOUSE_ENABLE
#    define POINTING_DEVICE_AUTO_MOUSE_ENABLE
#endif
#define AUTO_MOUSE_DEFAULT_LAYER 4
#define AUTO_MOUSE_TIME 650

/* ErgoKeeb Studio Trackball Orientation */
#define POINTING_DEVICE_ROTATION_180
/* End ErgoKeeb Studio Trackball Orientation */

/* ErgoKeeb Studio Auto-Mouse Toggle */
#define ERGOKEEB_AM_TOGGLE_COMBO_ENABLE 0
#define ERGOKEEB_AM_TOGGLE_KEY1_ROW 4
#define ERGOKEEB_AM_TOGGLE_KEY1_COL 6
#define ERGOKEEB_AM_TOGGLE_KEY2_ROW 4
#define ERGOKEEB_AM_TOGGLE_KEY2_COL 4
/* End ErgoKeeb Studio Auto-Mouse Toggle */

/* ErgoKeeb Studio Trackpad Config */
#define CIRQUE_PINNACLE_DIAMETER_MM 23
#define CIRQUE_PINNACLE_ATTENUATION EXTREG__TRACK_ADCCONFIG__ADC_ATTENUATE_4X
#define CIRQUE_PINNACLE_TAPPING_TERM 200
#define CIRQUE_PINNACLE_TAP_ENABLE
#define CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE
#define POINTING_DEVICE_GESTURES_SCROLL_ENABLE
#define POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE
#define ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT 1
/* End ErgoKeeb Studio Trackpad Config */

/* ErgoKeeb Studio Layer RGB */
#define ERGOKEEB_LAYER_RGB_ENABLE 1
#define ERGOKEEB_LAYER_RGB_TINT_ONLY 0
#define ERGOKEEB_LAYER_RGB_USE_GLOBAL_VAL 1
#define ERGOKEEB_LAYER_RGB_ACTIVE_MASK 0x3E
#define ERGOKEEB_LAYER_RGB_HSV_INIT { { 128, 255, 180 }, { 128, 255, 180 }, { 28, 255, 180 }, { 192, 255, 180 }, { 85, 255, 180 }, { 240, 255, 180 }, { 160, 255, 180 }, { 0, 0, 180 } }
/* End ErgoKeeb Studio Layer RGB */

/* ErgoKeeb Studio Layer CPI */
#define ERGOKEEB_LEFT_LAYER_CPI_ENABLE 0
#define ERGOKEEB_LEFT_LAYER_CPIS { 0, 0, 0, 0, 0, 0, 0, 0 }
#define ERGOKEEB_RIGHT_LAYER_CPI_ENABLE 0
#define ERGOKEEB_RIGHT_LAYER_CPIS { 0, 0, 0, 0, 0, 0, 0, 0 }
/* End ErgoKeeb Studio Layer CPI */

/* ErgoKeeb Studio CAD Config */
#define ERGOKEEB_CAD_PROFILE 0
#define ERGOKEEB_CAD_RELEASE_MS 140
#define ERGOKEEB_CAD_FLAGS 0x00
/* End ErgoKeeb Studio CAD Config */

#define EECONFIG_USER_DATA_SIZE 128
#define ERGOKEEB_MODEL_NAME "Corne TP-R"

//#define MASTER_RIGHT