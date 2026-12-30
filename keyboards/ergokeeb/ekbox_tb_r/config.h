#pragma once

#define SERIAL_USART_TX_PIN GP12
#define SERIAL_USART_RX_PIN GP13
#define SERIAL_USART_PIN_SWAP
#define SERIAL_USART_FULL_DUPLEX

#define USB_VBUS_PIN GP11

#define I2C_DRIVER I2CD1
// #define I2C1_SDA_PIN GP24
// #define I2C1_SCL_PIN GP25

#define MATRIX_ROWS 8
#define MATRIX_ROWS_PER_SIDE (MATRIX_ROWS / 2)
#define MATRIX_COLS 5

// Split handedness: EE_HANDS allows plugging USB-C into either Left or Right side
// (flash _left.uf2 to Left half and _right.uf2 to Right half; or switch to MASTER_LEFT / MASTER_RIGHT)
//#define MASTER_LEFT
//#define MASTER_RIGHT
#define EE_HANDS

/* RP2040- and hardware-specific config */
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET
#define RP2040_BOOTLOADER_DOUBLE_TAP_RESET_TIMEOUT 1000U

#define PICO_XOSC_STARTUP_DELAY_MULTIPLIER 64

// // Trackpad configuration 
// #define CIRQUE_PINNACLE_DIAMETER_MM 23 //23 //35 //40

// // Optional enhancements
// #define CIRQUE_PINNACLE_TAP_ENABLE                  // Enable single-tap for left-click
// #define CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE        // Enable secondary tap (e.g., right-click)
// #define POINTING_DEVICE_GESTURES_SCROLL_ENABLE      // Enable edge/circular scrolling
// #define POINTING_DEVICE_ROTATION_90                 // Adjust if the trackpad orientation requires rotation (common in split keyboards) default left, 270 top

// #define POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE              // (Optional) Enable inertial cursor. Cursor continues moving after a flick gesture and slows down by kinetic friction.

// // Chip Select pin for the trackpad
// #define CIRQUE_PINNACLE_SPI_CS_PIN GP17 
// #define CIRQUE_PINNACLE_SPI_CS_PIN_RIGHT GP17

// Trackball configuration
// Set the layer activated when moving the trackball
#define PMW33XX_CS_PIN      GP17
#define PMW3389_CPI         1000  // Sets default tracking speed (CPI range: 50-16000 
//#define POINTING_DEVICE_INVERT_Y
#define POINTING_DEVICE_AUTO_MOUSE_ENABLE
#define AUTO_MOUSE_DEFAULT_LAYER 4 
#define AUTO_MOUSE_TIME 650     // Timeout in milliseconds before returning to the previous layer

#define POINTING_DEVICE_RIGHT  //POINTING_DEVICE_COMBINED
#define POINTING_DEVICE_TASK_THROTTLE_MS 1
#define POINTING_DEVICE_DRAG_SCROLL_ENABLE
#define POINTING_DEVICE_DRAG_SCROLL_DOWNSCALE 8
#define SPLIT_POINTING_ENABLE

// ST7789 Display configuration
#define ST7789_NUM_DEVICES 1
#define QUANTUM_PAINTER_NUM_DEVICES 1  // Default is increase for multiple displays

/* SPI Setting */
#define SPI_DRIVER      SPID0
#define SPI_CS_PIN      GP15// Chip Select
#define SPI_SCK_PIN     GP18// Clock
#define SPI_MOSI_PIN    GP19// Master -> Slave
#define SPI_MISO_PIN    GP16// Master <- Slave
#define SPI_DIVISOR     1    // SPI Clock Divisor
#define SPI_MODE        3

/* LCD setting */
#define LCD_RESET_PIN       GP24
#define LCD_DC_PIN          GP25
#define LCD_BACKLIGHT_PIN   GP10
#define LCD_HEIGHT          320//240
#define LCD_WIDTH           172
#define LCD_OFFSETX         34
#define LCD_OFFSETY         0
// #define LCD_HEIGHT          320//240
// #define LCD_WIDTH           135//172
// #define LCD_OFFSETX         52
// #define LCD_OFFSETY         40

#define BACKLIGHT_PWM_DRIVER PWMD5
#define BACKLIGHT_PWM_CHANNEL RP2040_PWM_CHANNEL_A
//#define BACKLIGHT_PWM_COUNTER_FREQUENCY 1000000 

//#define BACKLIGHT_LEVELS 5     // Number of brightness steps (max 31)
#define BACKLIGHT_DEFAULT_LEVEL 3    // Default brightness level (out of 5)
#define BACKLIGHT_ON_STATE 0   // Use 1 for high-active (common) or 0 for low-active
#define BACKLIGHT_DEFAULT_ON true    // Ensure backlight is ON by default

#define QUANTUM_PAINTER_LVGL_USE_CUSTOM_CONF
#define QUANTUM_PAINTER_DISPLAY_TIMEOUT 0

#define DEBUG_ACTION
#define OS_DETECTION_DEBUG_ENABLE

/* ErgoKeeb Studio Trackball Orientation */
#define POINTING_DEVICE_INVERT_Y
/* End ErgoKeeb Studio Trackball Orientation */

/* ErgoKeeb Studio Auto-Mouse Toggle */
#define ERGOKEEB_AM_TOGGLE_COMBO_ENABLE 1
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
#define ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT 0
/* End ErgoKeeb Studio Trackpad Config */

/* ErgoKeeb Studio Layer RGB */
#define ERGOKEEB_LAYER_RGB_ENABLE 0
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
#define ERGOKEEB_TB_CUSTOM_KB_HOOKS
#define ERGOKEEB_MODEL_NAME "EKBOX TB-R"