#pragma once

#define SERIAL_USART_TX_PIN GP12
#define USB_VBUS_PIN GP13

#define I2C_DRIVER I2CD1
#define I2C1_SDA_PIN GP6
#define I2C1_SCL_PIN GP7

/* RP2040- and hardware-specific config */
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET_TIMEOUT 500U
#define PICO_XOSC_STARTUP_DELAY_MULTIPLIER 64

// #define SPI_DRIVER      SPID0
// #define SPI_DIVISOR     1    // SPI Clock Divisor
// #define SPI_MODE        3

#define SPI_SCK_PIN   GP6
#define SPI_MOSI_PIN  GP7
#define SPI_MISO_PIN  GP4

#define PMW33XX_CS_PIN      GP5    
#define PMW3389_CPI         1000  // Sets default tracking speed 
//#define POINTING_DEVICE_INVERT_Y
//#define POINTING_DEVICE_ROTATION_270

#define POINTING_DEVICE_RIGHT
#define SPLIT_POINTING_ENABLE
#ifndef POINTING_DEVICE_AUTO_MOUSE_ENABLE
#    define POINTING_DEVICE_AUTO_MOUSE_ENABLE
#endif
#define AUTO_MOUSE_DEFAULT_LAYER 4

/* ErgoKeeb Studio Trackball Orientation */
#define POINTING_DEVICE_ROTATION_270
#define POINTING_DEVICE_INVERT_Y
/* End ErgoKeeb Studio Trackball Orientation */

/* ErgoKeeb Studio Auto-Mouse Toggle */
#define ERGOKEEB_AM_TOGGLE_COMBO_ENABLE 0
#define ERGOKEEB_AM_TOGGLE_KEY1_ROW 4
#define ERGOKEEB_AM_TOGGLE_KEY1_COL 6
#define ERGOKEEB_AM_TOGGLE_KEY2_ROW 4
#define ERGOKEEB_AM_TOGGLE_KEY2_COL 4
/* End ErgoKeeb Studio Auto-Mouse Toggle */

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
#define ERGOKEEB_MODEL_NAME "Corne TB-R"
//#define MASTER_RIGHT