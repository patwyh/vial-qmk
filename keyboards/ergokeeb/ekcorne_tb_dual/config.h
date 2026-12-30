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

/* SPI & PMW3389 hardware pins */
#define SPI_SCK_PIN   GP6
#define SPI_MOSI_PIN  GP7
#define SPI_MISO_PIN  GP4

#define PMW33XX_CS_PIN       GP5
#define PMW33XX_CS_PIN_RIGHT GP5

#define POINTING_DEVICE_COMBINED
#define SPLIT_POINTING_ENABLE

/* Persistent 64-byte user EEPROM datablock for live WebHID trackball settings */
#define EECONFIG_USER_DATA_SIZE 128

/* Managed trackball, scroll, auto-mouse, and custom feature settings */
#include "ergokeeb_generated_config.h"
