#pragma once

#define SERIAL_USART_TX_PIN GP12
#define SERIAL_USART_RX_PIN GP13
#define SERIAL_USART_PIN_SWAP
#define SERIAL_USART_FULL_DUPLEX

#define USB_VBUS_PIN GP11

#define I2C_DRIVER I2CD1
#define I2C1_SDA_PIN GP24
#define I2C1_SCL_PIN GP25

#define MATRIX_ROWS 8
#define MATRIX_ROWS_PER_SIDE (MATRIX_ROWS / 2)
#define MATRIX_COLS 5

/* RP2040- and hardware-specific config */
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET_TIMEOUT 1000U

#define PICO_XOSC_STARTUP_DELAY_MULTIPLIER 64

// Split handedness: EE_HANDS allows plugging USB-C into either Left or Right side
// (flash _left.uf2 to Left half and _right.uf2 to Right half; or switch to MASTER_LEFT / MASTER_RIGHT)
//#define MASTER_LEFT
//#define MASTER_RIGHT
#define EE_HANDS

// Trackball configurationf
// Set the layer activated when moving the trackball
#define PMW33XX_CS_PIN      GP17    
#define PMW3389_CPI         1000  // Sets default tracking speed (CPI range: 50-16000 
#define POINTING_DEVICE_AUTO_MOUSE_ENABLE
#define AUTO_MOUSE_DEFAULT_LAYER 4 
#define AUTO_MOUSE_TIME 650     // Timeout in milliseconds before returning to the previous layer
#define POINTING_DEVICE_COMBINED
#define POINTING_DEVICE_TASK_THROTTLE_MS 1
#define SPLIT_POINTING_ENABLE

/* SPI Setting */
#define SPI_DRIVER      SPID0
#define SPI_CS_PIN      GP15     // Chip Select
#define SPI_SCK_PIN     GP18     // Clock
#define SPI_MOSI_PIN    GP19     // Master -> Slave
#define SPI_MISO_PIN    GP16     // Master <- Slave
#define SPI_DIVISOR     1    // SPI Clock Divisor
#define SPI_MODE        3

/* ErgoKeeb Studio Trackball Orientation */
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
#define ERGOKEEB_TB_SKIP_COMBINED_KB
#define ERGOKEEB_MODEL_NAME "EKBOX DualTB"

