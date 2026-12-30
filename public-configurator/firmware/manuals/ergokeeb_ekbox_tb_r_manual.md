# EKBOX TB right — Quick Setup Guide

Thank you for choosing **ergokeeb**. This guide covers first-time connection, trackball controls, live customization, and firmware updates for your **EKBOX TB right**.

## Hardware at a Glance

| Specification | Details |
| --- | --- |
| Model / Firmware | `ergokeeb/ekbox_tb_r:default` |
| USB ID | `0x4653:0x0013` (v1.1.0) |
| Controller | RP2040 (`rp2040` bootloader) |
| Layout | Split 36 keys (8×5 matrix, 8 layers) |
| USB-C Side | Either Left or Right (EE_HANDS) |
| Pointing Device | Right PMW3389 · Live WebHID |
| Display | ST7789 TFT LCD (LVGL) |
| Lighting | Backlight |
| Vial Configurator | Enabled (Live Remapping) |

---

## 1. First-Time Connection

> **Important Safety Tip:** Always connect the **TRRS cable** between both halves **before** plugging in the **USB-C cable** (and unplug USB-C before unplugging TRRS) to protect the split link.

1. Place both halves comfortably on your desk and plug the **TRRS cable** firmly into both halves.
2. **USB-C Connection:** Either Left or Right half (EE_HANDS — plug USB-C into whichever side you prefer).
3. Your OS recognizes the keyboard automatically as a standard USB HID device — **no drivers required**.
4. Confirm the display powers on and shows the active layer indicator.

## 2. Trackball & Scroll Controls

- **Right Trackball:** Cursor + Scroll · **1000 CPI** (Snipe: **400 CPI**)
  - Layer overrides: L0 (BASE) → **Cursor Only**, L1 (NAV) → **Scroll Only**, L2 (NUM) → **Cursor Only**, L3 (SYM) → **Cursor Only**, L4 (MOUSE) → **Cursor Only**

### Auto-Mouse Layer

- Moving the trackball automatically switches to **Layer 4** (timeout **650 ms**, threshold **10**) so mouse click keys are ready immediately.
- Scroll motion does **not** interrupt typing or active layers.
- **Quick 2-Key Toggle:** Press matrix keys **(4, 6)** + **(4, 4)** together to toggle the Auto-Mouse layer **ON / OFF** at any time.

## 3. Customize Live in Your Browser

1. Open **https://config.ergokeeb.com/** in **Google Chrome**, **Microsoft Edge**, or **Brave** (WebHID required).
2. Click **Connect ErgoKeeb** and select **EKBOX TB right** from the browser popup.
3. Adjust **Trackball & Scroll** modes, CPI, scroll speed, Auto-Mouse layer, and **2-key Auto-Mouse toggle** live — then click **Save to Keyboard** to store in EEPROM permanently.
4. Use the **Keymap**, **Combos**, **Tap Dance**, **Macros**, and **Key Overrides** tabs to customize your layout (no reflashing needed).

### Vial Security Unlock

- When editing sensitive settings (Macros / Combos / Security), hold **(0, 0) + (0, 1)** simultaneously for ~2 seconds until the progress bar fills.

## 4. Default Layers Overview

| Layer | Name | Key Highlights |
| --- | --- | --- |
| **L0** | BASE | Base typing layer (alphas, punctuation, home-row mods / thumb layer-taps) |
| **L1** | NAV | 0 mapped keys |
| **L2** | NUM | 0 mapped keys |
| **L3** | SYM | 0 mapped keys |
| **L4** | MOUSE | 0 mapped keys |
| **L5** | EXTRA | 0 mapped keys |

## 5. Entering Bootloader / Updating Firmware

Only enter bootloader mode when updating `.uf2` firmware:
- **Double-tap Reset:** Quickly double-tap the physical reset button on the half you want to update.
- **Bootmagic:** Unplug USB-C, then hold the corner key while plugging back in (Left: hold **(0,1)** · Right: hold **(4,1)**).
- Drag and drop the matching `.uf2` file onto the **`RPI-RP2`** drive. The half reboots automatically.
- *Note for EE_HANDS boards:* Flash `*_left.uf2` to the **Left** half and `*_right.uf2` to the **Right** half once. After that, USB-C works on **either side**.

## 6. Troubleshooting & FAQ

- **One half does not respond:** Unplug USB-C, reseat the TRRS cable completely until it clicks, then reconnect USB-C.
- **Left/Right halves are swapped:** Reflash `*_left.uf2` to the Left half and `*_right.uf2` to the Right half so EEPROM handedness matches.
- **Browser says WebHID unavailable:** Open the configurator in Chrome, Edge, or Brave (Firefox and Safari do not support WebHID yet).
- **Trackball settings reset after power cycle:** Remember to click **Save to Keyboard** in the configurator so changes persist to EEPROM.
